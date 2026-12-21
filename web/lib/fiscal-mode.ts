// Opt in at build time so standalone and development installs keep their sandbox.
export const productionOnly = process.env.NEXT_PUBLIC_FISCAL_MODE === "live";
