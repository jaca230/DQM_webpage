// src/init-registries.js
import RegistryManager from '../managers/RegistryManager';
import FigureRegistry from './FigureRegistry';
import { createTabTypes } from '../tabs/tabTypes';

export default function initRegistries() {
  const registryManager = new RegistryManager();

  const figureRegistry = new FigureRegistry();
  registryManager.add('figures', figureRegistry);
  registryManager.add('tabs', createTabTypes());

  return registryManager;
}
