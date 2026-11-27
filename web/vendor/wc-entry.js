// The wallet window (Reown AppKit) for wallets that live in their own app.
// The site loads the built file only after someone taps "Connect wallet".
import { EthereumProvider } from '@walletconnect/ethereum-provider';
import { createAppKit } from '@reown/appkit/core';
import { ApiController } from '@reown/appkit-controllers';

/* Listed first in the window: Robinhood Wallet, from the maker of Robinhood Chain (its ID in Reown's wallet registry).
   The registry does not list chain 4663 for it yet, so the chain filter alone would leave it out. */
const FIRST_WALLETS = ['8837dd9413b1d9b585ee937d27a816590248386d9dbf59f5cd3422dbbb65683e'];

export async function create({ projectId, chain, metadata }) {
  const provider = await EthereumProvider.init({
    projectId, metadata, optionalChains: [chain.id], rpcMap: { [chain.id]: chain.rpc },
    showQrModal: false, telemetryEnabled: false,
    // the link may only send transactions and change network: no permission to sign messages is asked for
    optionalMethods: ['eth_sendTransaction', 'wallet_switchEthereumChain', 'wallet_addEthereumChain']
  });
  let view = null;
  async function open() {
    if (!view) {
      view = createAppKit({
        projectId, metadata, universalProvider: provider.signer, manualWCControl: true,
        networks: [{ id: chain.id, caipNetworkId: `eip155:${chain.id}`, chainNamespace: 'eip155', name: chain.name,
          nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
          rpcUrls: { default: { http: [chain.rpc] } }, blockExplorers: { default: { name: 'Explorer', url: chain.explorer } } }],
        features: { analytics: false, email: false, socials: false },
        enableCoinbase: false, enableInjected: false, enableEIP6963: false,
        featuredWalletIds: FIRST_WALLETS,
        themeMode: 'light', themeVariables: { '--w3m-z-index': 1000 }
      });
      await view.ready();
    }
    // the first screen is drawn once, so wait (briefly) for the wallet list before showing it
    await Promise.race([ApiController.prefetch({ fetchNetworkImages: false, fetchConnectorImages: false, fetchWalletRanks: false }), new Promise(r => setTimeout(r, 6000))]);
    await view.open();
    view.replace('ConnectingWalletConnectBasic');   // phones: a short wallet list with search; computers: a QR code
    return view;
  }
  /* resolves when a wallet approves; rejects if the window is closed first */
  async function connect() {
    const window_ = await open();
    let stop = null;
    try {
      await new Promise((ok, fail) => {
        stop = window_.subscribeState(state => {
          if (!state.open && !provider.session) { provider.signer.abortPairingAttempt(); fail(new Error('WINDOW_CLOSED')); }
        });
        provider.connect().then(ok, fail);
      });
    } finally {
      if (stop) stop();
      await window_.close();
    }
  }
  return { provider, connect };
}
