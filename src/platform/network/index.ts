import NetInfo from '@react-native-community/netinfo';

export interface NetworkStatus {
  isConnected: boolean;
  isInternetReachable: boolean;
}

export type NetworkStatusListener = (status: NetworkStatus) => void;

export interface INetworkService {
  getNetworkStatus(): Promise<NetworkStatus>;
  onNetworkChange(listener: NetworkStatusListener): () => void;
}

export class PlatformNetworkService implements INetworkService {
  async getNetworkStatus(): Promise<NetworkStatus> {
    const state = await NetInfo.fetch();
    return {
      isConnected: Boolean(state.isConnected),
      isInternetReachable: state.isInternetReachable ?? Boolean(state.isConnected),
    };
  }

  onNetworkChange(listener: NetworkStatusListener): () => void {
    const unsubscribe = NetInfo.addEventListener((state) => {
      listener({
        isConnected: Boolean(state.isConnected),
        isInternetReachable: state.isInternetReachable ?? Boolean(state.isConnected),
      });
    });
    return unsubscribe;
  }
}

export const networkService: INetworkService = new PlatformNetworkService();
