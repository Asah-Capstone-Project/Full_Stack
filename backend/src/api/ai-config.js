// Shared by runtime, deployment and the live contract probe. Never reads .env itself.
export function readAiTimeouts(env) {
  const integer = (key, fallback, min, max) => {
    const value = Number(env[key] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`Environment ${key} tidak valid.`);
    return value;
  };
  return {
    forecastTimeout: integer('AI_FORECAST_TIMEOUT_MS', 30000, 1, 90000),
    forecastRetries: integer('AI_FORECAST_MAX_RETRIES', 1, 0, 1),
    explanationTimeout: integer('AI_EXPLANATION_TIMEOUT_MS', 20000, 1, 90000),
    totalTimeout: integer('AI_TOTAL_TIMEOUT_MS', 90000, 1, 90000),
  };
}

export function aiTimeoutEnvironment(options) {
  return {
    AI_FORECAST_TIMEOUT_MS: String(options.forecastTimeout),
    AI_FORECAST_MAX_RETRIES: String(options.forecastRetries),
    AI_EXPLANATION_TIMEOUT_MS: String(options.explanationTimeout),
    AI_TOTAL_TIMEOUT_MS: String(options.totalTimeout),
  };
}
