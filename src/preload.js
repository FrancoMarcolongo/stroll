const { contextBridge, ipcRenderer, webUtils } = require('electron');

const INVOKE = new Set([
  'state:get', 'todo:add', 'todo:update', 'todo:delete', 'todo:handoff', 'todo:setStart', 'todo:startNow',
  'fs:complete', 'fs:peek', 'fs:refs', 'fs:display', 'dialog:pickFiles',
  'session:create', 'session:buffer', 'session:paste', 'session:lastReply', 'postcard:save', 'clock:place', 'session:kill', 'session:forget', 'session:rename', 'session:link',
  'session:clearRestorable', 'session:markRead', 'session:mute', 'sessions:clearClosed',
  'run:markRead', 'run:decide', 'run:allowAll', 'run:events', 'run:cancel', 'run:reviewed', 'run:forget', 'runs:clearFinished',
  'workflow:add', 'workflow:update', 'workflow:delete', 'workflow:start', 'workflow:prepare', 'workflow:dismiss',
  'workflow:render', 'workflow:fromSession', 'workflow:fromRun',
  'trail:add', 'trail:update', 'trail:delete', 'trail:suggestion', 'trail:condense', 'session:setTrail',
  'recent:list', 'elsewhere:list', 'dialog:pickDir', 'open:external', 'config:set', 'app:checkUpdates', 'app:applyUpdate', 'app:whatsNew',
  'remote:get', 'remote:pair', 'remote:cancelPair', 'remote:forget', 'remote:testPush',
]);
const SEND = new Set(['session:write', 'session:resize', 'session:interrupt', 'ui:focus']);
const ON = new Set([
  'state:changed', 'session:data', 'session:exit', 'session:size', 'run:event', 'ui:navigate', 'ui:command', 'ui:window-focus',
  'ui:error', 'ui:update', 'config:changed', 'remote:changed',
]);

contextBridge.exposeInMainWorld('stroll', {
  invoke: (channel, ...args) => {
    if (!INVOKE.has(channel)) throw new Error(`blocked channel ${channel}`);
    return ipcRenderer.invoke(channel, ...args);
  },
  send: (channel, ...args) => { if (SEND.has(channel)) ipcRenderer.send(channel, ...args); },
  on: (channel, fn) => {
    if (!ON.has(channel)) throw new Error(`blocked channel ${channel}`);
    const listener = (_e, ...args) => fn(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  platform: process.platform,
  // Absolute path of a file dropped on the window (File.path is gone in current Electron).
  pathForFile: file => webUtils.getPathForFile(file),
});
