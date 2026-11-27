// name of the contract's own error behind a failed call, whatever shape the node reports it in
import { decodeErrorResult } from 'viem';
export function revertName(error, abi) {
  for (let e = error, depth = 0; e && depth < 12; e = e.cause || e.error, depth++) {
    if (e.data && e.data.errorName) return e.data.errorName;
    for (const d of [e.data, e.data && e.data.data, e.raw]) {
      if (typeof d === 'string' && /^0x[0-9a-fA-F]{8}/.test(d)) {
        try { return decodeErrorResult({ abi, data: d }).errorName; } catch (x) { /* not one of ours */ }
      }
    }
  }
  return null;
}
