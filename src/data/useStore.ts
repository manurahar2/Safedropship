import { useSyncExternalStore } from 'react'
import { apiService, type AppState } from './apiService'

/** Live, persisted workspace state shared by every page. */
export function useStore(): AppState {
  return useSyncExternalStore(apiService.subscribe, apiService.getState, apiService.getState)
}
