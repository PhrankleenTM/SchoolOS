import { env } from './env.js';

export const APP_NAME = 'SchoolOS';

export const deploymentMode = env.DEPLOYMENT_MODE;
export const isSaas = deploymentMode === 'saas';
export const isSingle = deploymentMode === 'single';
