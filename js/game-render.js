import { backgroundMethods } from './game-background.js';
import { drawMethods } from './game-draw.js';

export const renderMethods = {
  ...backgroundMethods,
  ...drawMethods,
};
