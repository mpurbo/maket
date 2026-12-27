/**
 * The variables for every command that may install packages: no script of a package runs, and only the registry is used.
 * pnpm 11 and later read only their own names.
 */
export const PACKAGE_RULES = {
  npm_config_ignore_scripts: "true",
  npm_config_registry: "https://registry.npmjs.org/",
  pnpm_config_ignore_scripts: "true",
  pnpm_config_registry: "https://registry.npmjs.org/",
};
