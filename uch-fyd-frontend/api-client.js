window.UCHFYD_API = {
  async request(path, options = {}) {
    const config = window.UCHFYD_CONFIG || {};
    const {
      token = localStorage.getItem("uchfyd-token"),
      apiBaseUrl = config.apiBaseUrl || "http://localhost:4100",
      ...fetchOptions
    } = options;
    const headers = { "Content-Type": "application/json", ...(fetchOptions.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const response = await fetch(`${apiBaseUrl}${path}`, { ...fetchOptions, headers });
      const body = response.status === 204 ? null : await response.json().catch(() => null);
      if (!response.ok) {
        const error = new Error(body?.message || body?.error || `HTTP ${response.status}`);
        error.status = response.status;
        error.body = body;
        throw error;
      }
      return body;
    } catch (error) {
      if (error instanceof TypeError) error.networkError = true;
      throw error;
    }
  }
};
