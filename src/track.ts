// Analytics disabled — clean no-op so all callers remain intact without sending events.
export const track = (_name: string, _params: Record<string, string | number> = {}) => {};
