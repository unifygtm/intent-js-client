import { buildBundle } from './bundle';

buildBundle('./src/browser/index.ts', './dist/js/browser/index.min.js', 'iife');
