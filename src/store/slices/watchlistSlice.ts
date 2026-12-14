import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { MarketCatalogItem, WatchlistItem, WatchlistMeta } from '../../types';

interface WatchlistState {
  items: WatchlistItem[];
  meta: WatchlistMeta | null;
  catalog: MarketCatalogItem[];
  catalogMeta: WatchlistMeta | null;
}

const initialState: WatchlistState = {
  items: [],
  meta: null,
  catalog: [],
  catalogMeta: null,
};

export const watchlistSlice = createSlice({
  name: 'watchlist',
  initialState,
  reducers: {
    setWatchlistState: (
      state,
      action: PayloadAction<{ items: WatchlistItem[]; meta?: WatchlistMeta | null }>
    ) => {
      state.items = action.payload.items;
      if (action.payload.meta !== undefined) {
        state.meta = action.payload.meta;
      }
    },
    setMarketCatalogState: (
      state,
      action: PayloadAction<{ catalog: MarketCatalogItem[]; meta?: WatchlistMeta | null }>
    ) => {
      state.catalog = action.payload.catalog;
      if (action.payload.meta !== undefined) {
        state.catalogMeta = action.payload.meta;
      }
    },
    addWatchlistItemState: (state, action: PayloadAction<WatchlistItem>) => {
      const exists = state.items.some((item) => item.id === action.payload.id);
      if (!exists) {
        state.items.push(action.payload);
      }
      state.catalog = state.catalog.map((c) =>
        c.ticker === action.payload.ticker
          ? { ...c, inWatchlist: true, watchlistItemId: action.payload.id }
          : c
      );
    },
    updateWatchlistItemState: (state, action: PayloadAction<WatchlistItem>) => {
      const idx = state.items.findIndex((item) => item.id === action.payload.id);
      if (idx !== -1) {
        state.items[idx] = action.payload;
      }
    },
    removeWatchlistItemState: (state, action: PayloadAction<string>) => {
      const removed = state.items.find((item) => item.id === action.payload);
      state.items = state.items.filter((item) => item.id !== action.payload);
      if (removed) {
        state.catalog = state.catalog.map((c) =>
          c.ticker === removed.ticker ? { ...c, inWatchlist: false, watchlistItemId: null } : c
        );
      }
    },
  },
});

export const {
  setWatchlistState,
  setMarketCatalogState,
  addWatchlistItemState,
  updateWatchlistItemState,
  removeWatchlistItemState,
} = watchlistSlice.actions;

export default watchlistSlice.reducer;
