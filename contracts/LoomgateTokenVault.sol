// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title LoomgateTokenVault
/// @notice A vault owned by one person that pays in one ERC-20 token, such as a stablecoin.
///         AI agents hold their own keys and may only pay approved payees, inside limits the
///         owner sets. Larger payments wait for the owner.
/// @dev This code has NOT had an independent audit. Funds placed in a vault are at risk.
///      The token is fixed when the vault is created, and every amount is in its smallest unit.
///      Money is added with an ordinary token transfer to the vault, so no allowance is needed.
///      A token's issuer can have powers of its own, such as pausing transfers or freezing
///      addresses, and the vault cannot overrule them. Daily limits reset at 00:00 UTC.
contract LoomgateTokenVault {
    uint256 public constant VERSION = 2;
    uint256 private constant MAX_TEXT = 140;
    uint256 private constant MAX_NAME = 40;
    uint256 public constant MAX_WAITING_PER_AGENT = 10;

    enum Status {
        Pending,
        Paid,
        Rejected
    }

    struct Agent {
        bool listed;
        bool active;
        uint32 epoch; // goes up on revoke, so older requests can never be approved
        uint32 day; // UTC day that spentToday belongs to
        uint64 expiresAt; // 0 = no expiry
        uint128 perPayment; // largest single payment
        uint128 dailyLimit; // largest total per UTC day
        uint128 approvalAbove; // payments larger than this wait for the owner
        uint128 spentToday;
        string name;
    }

    struct Payee {
        bool listed;
        bool allowed;
        string name;
    }

    struct Request {
        address agent;
        uint64 createdAt;
        uint32 agentEpoch;
        address payee;
        uint128 amount;
        Status status;
        string memo;
    }

    address public immutable owner;
    address public immutable token;
    bool public paused;
    uint256 private _lock = 1;

    mapping(address => Agent) private _agents;
    mapping(address => Payee) private _payees;
    address[] private _agentList;
    address[] private _payeeList;
    Request[] private _requests;
    uint256[] private _pending;
    mapping(uint256 => uint256) private _pendingSlot; // request id => index in _pending + 1
    mapping(address => uint256) private _waitingBy;

    // per-payee cap: the most one payee may receive per UTC day, across all agents (0 = no cap of its own)
    struct PayeeLimit {
        uint128 dailyCap;
        uint32 day; // UTC day that paidToday belongs to
        uint128 paidToday; // counted while a cap is set
    }
    mapping(address => PayeeLimit) private _payeeLimits;

    // two-person approval: above coApproveAbove, a payment waits for the owner AND the co-approver
    address public coApprover; // address(0) = off
    uint128 public coApproveAbove;
    uint32 private _coEpoch; // goes up on every change, so signatures given before it no longer count
    struct Approval {
        uint32 coEpoch;
        bool byOwner;
        bool byCo;
    }
    mapping(uint256 => Approval) private _approvals;

    event Withdrawn(uint256 amount);
    event TokenRescued(address indexed token, uint256 amount);
    event PausedSet(bool paused);
    event AgentSet(address indexed agent, string name, uint128 perPayment, uint128 dailyLimit, uint128 approvalAbove, uint64 expiresAt);
    event AgentRevoked(address indexed agent);
    event PayeeSet(address indexed payee, string name, bool allowed);
    event PaymentRequested(uint256 indexed id, address indexed agent, address indexed payee, uint256 amount, string memo);
    event PaymentMade(uint256 indexed id, address indexed agent, address indexed payee, uint256 amount, string memo);
    event PaymentRejected(uint256 indexed id);
    event PayeeLimitSet(address indexed payee, uint128 dailyCap);
    event CoApproverSet(address indexed coApprover, uint128 above);
    event PaymentApproved(uint256 indexed id, address indexed by);

    error NotOwner();
    error VaultPaused();
    error AgentInactive();
    error AgentExpired();
    error PayeeNotAllowed();
    error ZeroAmount();
    error OverPaymentLimit();
    error OverDailyLimit();
    error InsufficientBalance();
    error NotPending();
    error TextTooLong();
    error BadLimits();
    error BadAddress();
    error TooManyWaiting();
    error TransferFailed();
    error Reentrancy();
    error OverPayeeLimit();
    error NotApprover();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    /// @dev There is no payable function: ETH sent to this vault is refused.
    constructor(address token_) {
        if (token_.code.length == 0) revert BadAddress();
        owner = msg.sender;
        token = token_;
    }

    // ----------------------------------------------------------------- owner

    function withdraw(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (amount > _held()) revert InsufficientBalance();
        emit Withdrawn(amount);
        _send(token, owner, amount);
    }

    /// @notice Returns tokens that were sent here by mistake to the owner. Agents cannot call this.
    function rescueToken(address other, uint256 amount) external onlyOwner nonReentrant {
        emit TokenRescued(other, amount);
        _send(other, owner, amount);
    }

    /// @notice Stops every new payment, including approvals, until switched back on.
    function setPaused(bool value) external onlyOwner {
        paused = value;
        emit PausedSet(value);
    }

    function setAgent(
        address agent,
        string calldata name,
        uint128 perPayment,
        uint128 dailyLimit,
        uint128 approvalAbove,
        uint64 expiresAt
    ) external onlyOwner {
        // the agent must hold its own key, never the owner key
        if (agent == address(0) || agent == owner || agent == address(this) || agent == token || agent == coApprover) revert BadAddress();
        if (bytes(name).length > MAX_NAME) revert TextTooLong();
        if (perPayment == 0 || dailyLimit < perPayment) revert BadLimits();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert BadLimits();
        Agent storage a = _agents[agent];
        if (!a.listed) {
            a.listed = true;
            _agentList.push(agent);
        }
        a.active = true;
        a.name = name;
        a.perPayment = perPayment;
        a.dailyLimit = dailyLimit;
        a.approvalAbove = approvalAbove;
        a.expiresAt = expiresAt;
        emit AgentSet(agent, name, perPayment, dailyLimit, approvalAbove, expiresAt);
    }

    function revokeAgent(address agent) external onlyOwner {
        Agent storage a = _agents[agent];
        if (!a.active) revert AgentInactive();
        a.active = false;
        a.epoch += 1;
        emit AgentRevoked(agent);
    }

    function setPayee(address payee, string calldata name, bool allowed) external onlyOwner {
        // tokens paid to the vault itself or to the token contract would achieve nothing or be lost
        if (payee == address(0) || payee == address(this) || payee == token) revert BadAddress();
        if (bytes(name).length > MAX_NAME) revert TextTooLong();
        Payee storage p = _payees[payee];
        if (!p.listed) {
            p.listed = true;
            _payeeList.push(payee);
        }
        p.allowed = allowed;
        p.name = name;
        emit PayeeSet(payee, name, allowed);
    }

    /// @notice Caps what one payee can receive per UTC day, whichever agent pays. 0 removes the cap.
    ///         Payments are counted from the moment a cap is set.
    function setPayeeLimit(address payee, uint128 dailyCap) external onlyOwner {
        if (!_payees[payee].listed) revert PayeeNotAllowed();
        PayeeLimit storage pl = _payeeLimits[payee];
        if (pl.dailyCap == 0 && dailyCap != 0) {
            pl.day = _today();
            pl.paidToday = 0;
        }
        pl.dailyCap = dailyCap;
        emit PayeeLimitSet(payee, dailyCap);
    }

    /// @notice Names a second person who must also approve payments above `above`.
    ///         address(0) turns two-person approval off. Any change voids signatures already given.
    function setCoApprover(address who, uint128 above) external onlyOwner {
        if (who == owner || who == address(this) || who == token || _agents[who].listed) revert BadAddress();
        coApprover = who;
        coApproveAbove = above;
        _coEpoch += 1;
        emit CoApproverSet(who, above);
    }

    /// @notice Pays a waiting request. The rules in force now still apply. Above the two-person
    ///         threshold, the owner and the co-approver must both call this before anything is paid.
    function approve(uint256 id) external nonReentrant {
        bool byOwner = msg.sender == owner;
        bool byCo = coApprover != address(0) && msg.sender == coApprover;
        if (!byOwner && !byCo) revert NotOwner();
        Request storage r = _pendingRequest(id);
        Agent storage a = _agents[r.agent];
        if (!a.active || a.epoch != r.agentEpoch) revert AgentInactive();
        _check(a, r.payee, r.amount);
        if (_held() < r.amount) revert InsufficientBalance();
        if (_needsTwo(r.amount)) {
            Approval storage s = _approvals[id];
            if (s.coEpoch != _coEpoch) {
                s.coEpoch = _coEpoch;
                s.byOwner = false;
                s.byCo = false;
            }
            if (byOwner) s.byOwner = true;
            else s.byCo = true;
            emit PaymentApproved(id, msg.sender);
            if (!(s.byOwner && s.byCo)) return;
        } else if (!byOwner) {
            revert NotApprover(); // below the threshold the owner decides alone
        }
        _dropPending(id);
        _pay(id, r, a);
    }

    /// @notice The owner or the co-approver can turn a waiting request down.
    function reject(uint256 id) external {
        if (msg.sender != owner && (coApprover == address(0) || msg.sender != coApprover)) revert NotOwner();
        Request storage r = _pendingRequest(id);
        r.status = Status.Rejected;
        _dropPending(id);
        emit PaymentRejected(id);
    }

    // ----------------------------------------------------------------- agent

    /// @notice Called with the agent's own key. Pays at once when the amount is at or
    ///         below the approval threshold, otherwise records a request for the owner.
    function requestPayment(address payee, uint128 amount, string calldata memo)
        external
        nonReentrant
        returns (uint256 id, Status status)
    {
        Agent storage a = _agents[msg.sender];
        if (!a.active) revert AgentInactive();
        if (bytes(memo).length > MAX_TEXT) revert TextTooLong();
        _check(a, payee, amount);
        bool waits = amount > a.approvalAbove || _needsTwo(amount);
        if (!waits && _held() < amount) revert InsufficientBalance();

        id = _requests.length;
        _requests.push(Request(msg.sender, uint64(block.timestamp), a.epoch, payee, amount, Status.Pending, memo));
        if (waits) {
            // a runaway agent cannot bury the owner in requests
            if (_waitingBy[msg.sender] >= MAX_WAITING_PER_AGENT) revert TooManyWaiting();
            _waitingBy[msg.sender] += 1;
            _pending.push(id);
            _pendingSlot[id] = _pending.length;
            emit PaymentRequested(id, msg.sender, payee, amount, memo);
        } else {
            _pay(id, _requests[id], a);
        }
        status = _requests[id].status;
    }

    // ----------------------------------------------------------------- views

    function overview()
        external
        view
        returns (address vaultOwner, bool isPaused, uint256 balance, uint256 requests, uint256 waiting)
    {
        return (owner, paused, _held(), _requests.length, _pending.length);
    }

    function getAgent(address agent) public view returns (Agent memory data, uint256 remainingToday) {
        data = _agents[agent];
        if (data.day != _today()) data.spentToday = 0;
        if (data.active && data.dailyLimit > data.spentToday) remainingToday = data.dailyLimit - data.spentToday;
    }

    function getAgents()
        external
        view
        returns (address[] memory list, Agent[] memory data, uint256[] memory remainingToday)
    {
        list = _agentList;
        data = new Agent[](list.length);
        remainingToday = new uint256[](list.length);
        for (uint256 i = 0; i < list.length; i++) (data[i], remainingToday[i]) = getAgent(list[i]);
    }

    function getPayees() external view returns (address[] memory list, Payee[] memory data) {
        list = _payeeList;
        data = new Payee[](list.length);
        for (uint256 i = 0; i < list.length; i++) data[i] = _payees[list[i]];
    }

    function getRequest(uint256 id) external view returns (Request memory) {
        return _requests[id];
    }

    /// @notice Requests from `offset` upwards, at most `limit` of them.
    function getRequests(uint256 offset, uint256 limit) external view returns (Request[] memory page) {
        uint256 total = _requests.length;
        if (offset >= total) return new Request[](0);
        uint256 size = total - offset;
        if (size > limit) size = limit;
        page = new Request[](size);
        for (uint256 i = 0; i < size; i++) page[i] = _requests[offset + i];
    }

    /// @notice Each payee's daily cap and what is left of it today (0 cap = no cap of its own).
    function getPayeeLimits()
        external
        view
        returns (address[] memory list, uint128[] memory dailyCap, uint256[] memory leftToday)
    {
        list = _payeeList;
        dailyCap = new uint128[](list.length);
        leftToday = new uint256[](list.length);
        for (uint256 i = 0; i < list.length; i++) {
            PayeeLimit storage pl = _payeeLimits[list[i]];
            dailyCap[i] = pl.dailyCap;
            if (pl.dailyCap != 0) {
                uint256 got = pl.day == _today() ? pl.paidToday : 0;
                if (pl.dailyCap > got) leftToday[i] = pl.dailyCap - got;
            }
        }
    }

    /// @notice Whether a request needs two signatures now, and which of them it has.
    function getApproval(uint256 id) external view returns (bool needsTwo, bool byOwner, bool byCo) {
        if (id >= _requests.length) revert NotPending();
        needsTwo = _needsTwo(_requests[id].amount);
        Approval storage s = _approvals[id];
        if (s.coEpoch == _coEpoch) (byOwner, byCo) = (s.byOwner, s.byCo);
    }

    function getPending() external view returns (uint256[] memory ids, Request[] memory data) {
        ids = _pending;
        data = new Request[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) data[i] = _requests[ids[i]];
    }

    // ----------------------------------------------------------------- internal

    function _today() private view returns (uint32) {
        return uint32(block.timestamp / 1 days);
    }

    function _check(Agent storage a, address payee, uint128 amount) private view {
        if (paused) revert VaultPaused();
        if (a.expiresAt != 0 && block.timestamp >= a.expiresAt) revert AgentExpired();
        if (!_payees[payee].allowed) revert PayeeNotAllowed();
        if (amount == 0) revert ZeroAmount();
        if (amount > a.perPayment) revert OverPaymentLimit();
        uint256 spent = a.day == _today() ? a.spentToday : 0;
        if (spent + amount > a.dailyLimit) revert OverDailyLimit();
        PayeeLimit storage pl = _payeeLimits[payee];
        if (pl.dailyCap != 0) {
            uint256 got = pl.day == _today() ? pl.paidToday : 0;
            if (got + amount > pl.dailyCap) revert OverPayeeLimit();
        }
    }

    function _needsTwo(uint128 amount) private view returns (bool) {
        return coApprover != address(0) && amount > coApproveAbove;
    }

    function _pendingRequest(uint256 id) private view returns (Request storage r) {
        if (id >= _requests.length || _pendingSlot[id] == 0) revert NotPending();
        r = _requests[id];
    }

    function _dropPending(uint256 id) private {
        uint256 slot = _pendingSlot[id];
        uint256 last = _pending[_pending.length - 1];
        _pending[slot - 1] = last;
        _pendingSlot[last] = slot;
        _pending.pop();
        delete _pendingSlot[id];
        _waitingBy[_requests[id].agent] -= 1;
    }

    function _pay(uint256 id, Request storage r, Agent storage a) private {
        uint32 today = _today();
        if (a.day != today) {
            a.day = today;
            a.spentToday = 0;
        }
        a.spentToday += r.amount;
        PayeeLimit storage pl = _payeeLimits[r.payee];
        if (pl.dailyCap != 0) {
            if (pl.day != today) {
                pl.day = today;
                pl.paidToday = 0;
            }
            pl.paidToday += r.amount;
        }
        r.status = Status.Paid;
        emit PaymentMade(id, r.agent, r.payee, r.amount, r.memo);
        _send(token, r.payee, r.amount);
    }

    /// @dev What the token reports the vault holds.
    function _held() private view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSignature("balanceOf(address)", address(this)));
        if (!ok || data.length < 32) revert TransferFailed();
        return abi.decode(data, (uint256));
    }

    /// @dev Accepts tokens that return true and tokens that return nothing. Anything else undoes the call.
    function _send(address asset, address to, uint256 amount) private {
        if (asset.code.length == 0) revert BadAddress();
        (bool ok, bytes memory data) = asset.call(abi.encodeWithSignature("transfer(address,uint256)", to, amount));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
