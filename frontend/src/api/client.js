import { Platform } from 'react-native';

const API_BASE_URL = __DEV__
  ? 'http://localhost:3000'
  : 'https://tropics-fritter-unread.ngrok-free.dev';

// Web-compatible storage
const storage = {
  async getItem(key) {
    if (Platform.OS === 'web') {
      try { return localStorage.getItem(key); } catch { return null; }
    }
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return await AsyncStorage.getItem(key);
  },
  async setItem(key, value) {
    if (Platform.OS === 'web') {
      try { localStorage.setItem(key, value); } catch { }
      return;
    }
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return await AsyncStorage.setItem(key, value);
  },
  async multiSet(pairs) {
    if (Platform.OS === 'web') {
      try { pairs.forEach(([k, v]) => localStorage.setItem(k, v)); } catch { }
      return;
    }
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return await AsyncStorage.multiSet(pairs);
  },
  async multiRemove(keys) {
    if (Platform.OS === 'web') {
      try { keys.forEach(k => localStorage.removeItem(k)); } catch { }
      return;
    }
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return await AsyncStorage.multiRemove(keys);
  },
};

async function request(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  const token = await storage.getItem('accessToken');

  const headers = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Handle FormData (file uploads)
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'שגיאה לא צפויה');
  }

  return data;
}

async function getStoredToken() {
  try {
    return await storage.getItem('accessToken');
  } catch {
    return null;
  }
}

export async function setTokens(accessToken, refreshToken) {
  await storage.multiSet([
    ['accessToken', accessToken],
    ['refreshToken', refreshToken],
  ]);
}

export async function clearTokens() {
  await storage.multiRemove(['accessToken', 'refreshToken', 'userData']);
}

export async function getStoredUser() {
  try {
    const data = await storage.getItem('userData');
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export async function setStoredUser(user) {
  await storage.setItem('userData', JSON.stringify(user));
}

// Auth API
export const authApi = {
  register: (phone, displayName) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone, displayName }),
    }),

  verifyOtp: (phone, code, displayName) =>
    request('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, code, displayName }),
    }),

  login: (phone) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),

  me: () => request('/api/auth/me'),
};

// Chains API
export const chainsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/chains?${qs}`);
  },

  get: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/chains/${id}?${qs}`);
  },

  create: (data) =>
    request('/api/chains', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  products: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/chains/${id}/products?${qs}`);
  },

  images: (id) => request(`/api/chains/${id}/images`),

  uploadImage: (id, imageUri) => {
    const formData = new FormData();
    formData.append('image', {
      uri: imageUri,
      type: 'image/jpeg',
      name: 'chain.jpg',
    });
    return request(`/api/chains/${id}/images`, {
      method: 'POST',
      body: formData,
    });
  },
};

// Products API
export const productsApi = {
  search: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/products/search?${qs}`);
  },

  smartSearch: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/products/smart-search?${qs}`);
  },

  prices: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/products/${id}/prices?${qs}`);
  },

  cheapest: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/products/cheapest?${qs}`);
  },

  categories: () => request('/api/products/categories/list'),

  recent: (limit = 10) => request(`/api/products/recent?limit=${limit}`),

  byCategory: (category, page = 1, limit = 20) =>
    request(`/api/products/byCategory?category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`),

  chainSummary: () => request('/api/products/chain-summary'),

  compare: (barcode) => request(`/api/products/compare/${barcode}`),
};

// Scraper API
export const scraperApi = {
  chains: () => request('/api/scraper/chains'),
  runAll: (options = {}) =>
    request('/api/scraper/run', {
      method: 'POST',
      body: JSON.stringify(options),
    }),
  runOrdered: (options = {}) =>
    request('/api/scraper/run-ordered', {
      method: 'POST',
      body: JSON.stringify(options),
    }),
  runChain: (chainKey, options = {}) =>
    request(`/api/scraper/run/${chainKey}`, {
      method: 'POST',
      body: JSON.stringify(options),
    }),
  jobs: () => request('/api/scraper/jobs'),
  status: () => request('/api/scraper/status'),
};

// Prices API
export const pricesApi = {
  upload: (data, imageUri) => {
    const formData = new FormData();
    Object.keys(data).forEach((key) => {
      if (data[key] !== null && data[key] !== undefined) {
        formData.append(key, String(data[key]));
      }
    });
    if (imageUri) {
      formData.append('image', {
        uri: imageUri,
        type: 'image/jpeg',
        name: 'price.jpg',
      });
    }
    return request('/api/prices', {
      method: 'POST',
      body: formData,
    });
  },

  pending: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/prices/pending?${qs}`);
  },

  verify: (id, decision, comment) =>
    request(`/api/prices/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ decision, comment }),
    }),

  get: (id) => request(`/api/prices/${id}`),
};

// NearMe API
export const nearmeApi = {
  cheapest: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/nearme/cheapest?${qs}`);
  },

  sales: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/nearme/sales?${qs}`);
  },

  chains: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/nearme/chains?${qs}`);
  },
};

// Navigation API
export const navApi = {
  cheapest: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/nav/cheapest?${qs}`);
  },

  route: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/nav/route?${qs}`);
  },

  scan: (barcode, params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/nav/scan/${barcode}?${qs}`);
  },
};

// Rankings API
export const rankingsApi = {
  get: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/rankings?${qs}`);
  },
};

// Lists API
export const listsApi = {
  list: () => request('/api/lists'),
  get: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/lists/${id}?${qs}`);
  },
  create: (data) =>
    request('/api/lists', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  addItem: (listId, productId) =>
    request(`/api/lists/${listId}/items`, {
      method: 'POST',
      body: JSON.stringify({ productId }),
    }),
  vote: (listId, productId) =>
    request(`/api/lists/${listId}/items/${productId}/vote`, {
      method: 'POST',
    }),
};

// Home API
export const homeApi = {
  dashboard: (lat, lng) =>
    request(`/api/home/dashboard?lat=${lat}&lng=${lng}`),
};

// Community API
export const communityApi = {
  feed: (lat, lng, page = 1) =>
    request(`/api/community/feed?lat=${lat}&lng=${lng}&page=${page}`),
  leaderboard: (period = 'weekly') =>
    request(`/api/community/leaderboard?period=${period}`),
};

export { API_BASE_URL };

// Deals API
export const dealsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/deals?${qs}`);
  },

  get: (id) => request(`/api/deals/${id}`),

  upload: (data, photos = []) => {
    const formData = new FormData();
    Object.keys(data).forEach((key) => {
      if (data[key] !== null && data[key] !== undefined) {
        formData.append(key, String(data[key]));
      }
    });
    photos.forEach((uri, i) => {
      formData.append('photos', {
        uri,
        type: 'image/jpeg',
        name: `deal_photo_${i}.jpg`,
      });
    });
    return request('/api/deals', {
      method: 'POST',
      body: formData,
    });
  },

  report: (id, comment) =>
    request(`/api/deals/${id}/report`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),

  like: (id) =>
    request(`/api/deals/${id}/like`, { method: 'POST' }),

  addPhotos: (id, photos = []) => {
    const formData = new FormData();
    photos.forEach((uri, i) => {
      formData.append('photos', {
        uri,
        type: 'image/jpeg',
        name: `deal_photo_${i}.jpg`,
      });
    });
    return request(`/api/deals/${id}/photos`, {
      method: 'POST',
      body: formData,
    });
  },

  nearby: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/deals/nearby/all?${qs}`);
  },

  expire: (id) =>
    request(`/api/deals/${id}/expire`, { method: 'PUT' }),

  searchBusinesses: (q, lat, lng) => {
    const params = { q };
    if (lat) params.lat = lat;
    if (lng) params.lng = lng;
    const qs = new URLSearchParams(params).toString();
    return request(`/api/deals/businesses/search?${qs}`);
  },

  lookupBarcode: (barcode, lat, lng) => {
    const params = {};
    if (lat) params.lat = lat;
    if (lng) params.lng = lng;
    const qs = new URLSearchParams(params).toString();
    return request(`/api/deals/barcode/${barcode}?${qs}`);
  },
};

// Compare API
export const compareApi = {
  listBaskets: () => request('/api/compare/baskets'),

  createBasket: (name, description, type = 'PERSONAL') =>
    request('/api/compare/baskets', {
      method: 'POST',
      body: JSON.stringify({ name, description, type }),
    }),

  getBasket: (id) => request(`/api/compare/baskets/${id}`),

  addItem: (basketId, barcode, productName, quantity = 1) =>
    request(`/api/compare/baskets/${basketId}/items`, {
      method: 'POST',
      body: JSON.stringify({ barcode, productName, quantity }),
    }),

  removeItem: (basketId, itemId) =>
    request(`/api/compare/baskets/${basketId}/items/${itemId}`, {
      method: 'DELETE',
    }),

  compareBasket: (id, lat, lng) => {
    const params = {};
    if (lat) params.lat = lat;
    if (lng) params.lng = lng;
    const qs = new URLSearchParams(params).toString();
    return request(`/api/compare/baskets/${id}/compare?${qs}`);
  },

  compareProduct: (barcode, lat, lng) => {
    const params = {};
    if (lat) params.lat = lat;
    if (lng) params.lng = lng;
    const qs = new URLSearchParams(params).toString();
    return request(`/api/compare/product/${barcode}?${qs}`);
  },

  listChains: () => request('/api/compare/chains'),
};

// Requests API (community help)
export const requestsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/requests?${qs}`);
  },

  get: (id) => request(`/api/requests/${id}`),

  create: (data) =>
    request('/api/requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  cancel: (id) =>
    request(`/api/requests/${id}/cancel`, { method: 'PUT' }),

  contribute: (id, data) =>
    request(`/api/requests/${id}/contribute`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  confirmContribution: (requestId, contribId) =>
    request(`/api/requests/${requestId}/contributions/${contribId}/confirm`, {
      method: 'POST',
    }),

  thank: (requestId, contribId, stars = 5) =>
    request(`/api/requests/${requestId}/contributions/${contribId}/thank`, {
      method: 'POST',
      body: JSON.stringify({ stars }),
    }),

  myRequests: () => request('/api/requests/my/requests'),
  myContributions: () => request('/api/requests/my/contributions'),
  myThanks: () => request('/api/requests/my/thanks'),
  stats: () => request('/api/requests/stats/overview'),
};

// Chain Portal API (for chain businesses)
export const chainPortalApi = {
  // Dashboard stats
  stats: () => request('/api/chain-portal/stats'),

  // Deals management
  listDeals: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/chain-portal/deals?${qs}`);
  },

  publishDeal: (data) =>
    request('/api/chain-portal/deals', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateDeal: (id, data) =>
    request(`/api/chain-portal/deals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteDeal: (id) =>
    request(`/api/chain-portal/deals/${id}`, { method: 'DELETE' }),

  // Bulk price upload
  uploadPrices: (prices) =>
    request('/api/chain-portal/prices', {
      method: 'POST',
      body: JSON.stringify({ prices }),
    }),

  // Admin: chain accounts management
  listAccounts: () => request('/api/chain-portal/accounts'),
  createAccount: (data) =>
    request('/api/chain-portal/accounts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  verifyAccount: (id) =>
    request(`/api/chain-portal/accounts/${id}/verify`, { method: 'PUT' }),
  suspendAccount: (id, reason) =>
    request(`/api/chain-portal/accounts/${id}/suspend`, {
      method: 'PUT',
      body: JSON.stringify({ reason }),
    }),
};

// Admin API
export const adminApi = {
  listUsers: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/admin/users?${qs}`);
  },
  suspendUser: (id, days, reason) =>
    request(`/api/admin/users/${id}/suspend`, {
      method: 'PUT',
      body: JSON.stringify({ days, reason }),
    }),
  banUser: (id, reason) =>
    request(`/api/admin/users/${id}/ban`, {
      method: 'PUT',
      body: JSON.stringify({ reason }),
    }),
  changeRole: (id, role) =>
    request(`/api/admin/users/${id}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    }),
};
