// DOM matchers (toBeDisabled, toHaveTextContent, ...) for component tests.
import "@testing-library/jest-dom/vitest";

// Global test setup for Vitest
// Add any global test utilities, mocks, or setup here

// Clean up after each test
afterEach(() => {
  // Restore all mocks after each test
  vi.restoreAllMocks();
});
