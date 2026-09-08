import base from '../../eslint.config.base.mjs';

export default [...base, { ignores: ['.next/**', 'next-env.d.ts'] }];
