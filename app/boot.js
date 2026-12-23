'use strict';
/* Startet die neueste vorhandene Spielversion: die mitgelieferte oder eine per Update geladene. */
const { app } = require('electron'), path = require('path'), versions = require('./versions.js');
const builtin = require('../package.json').version, dir = path.join(app.getPath('userData'), 'versionen');
let use = null;
if (app.requestSingleInstanceLock()) { try { use = versions.choose(dir, builtin); } catch (e) { console.error(e); } }
global.mapTycoon = { dir, version: use || builtin, updated: !!use };
try { require(use ? path.join(dir, use, 'app', 'main.js') : './main.js'); } catch (e) { if (!use) throw e; console.error('Update defekt, starte die mitgelieferte Version', e); global.mapTycoon = { dir, version: builtin, updated: false }; require('./main.js'); }
