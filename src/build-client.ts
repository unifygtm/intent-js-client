import packageJson from '../package.json';
import { buildBundle } from './bundle';

buildBundle('./src/client/index.ts', packageJson.module, 'esm');
buildBundle('./src/client/index.ts', packageJson.main, 'cjs');
