/**
 * Next.js start-up hook. The import sits inside the NEXT_RUNTIME check so the database
 * driver is compiled into the Node.js server only, never the edge bundle.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkDevelopmentDatabase } = await import("./instrumentation-node");
    void checkDevelopmentDatabase();
  }
}
