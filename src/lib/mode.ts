/** Build-time flag: static build has no server, accounts live in the browser. */
export const IS_STATIC = typeof __STATIC__ !== 'undefined' ? __STATIC__ : false;
