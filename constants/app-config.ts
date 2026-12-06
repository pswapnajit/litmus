import { SolanaCluster } from '@wallet-ui/react-native-web3js'

// The Litmus API holds the CoinGecko and RPC keys; the app ships with none.
export const API_URL = 'https://litmus-api.alibi-line.workers.dev'

export class AppConfig {
  static name = 'Litmus'
  static uri = 'https://github.com/pswapnajit/litmus'
  // Swaps go through Jupiter, so Litmus runs on mainnet. Reads go through the API's RPC proxy.
  static networks: SolanaCluster[] = [{ id: 'solana:mainnet', label: 'Mainnet', url: `${API_URL}/v1/rpc` }]
}
