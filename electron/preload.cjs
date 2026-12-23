const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld('vog', {
  pickFiles: call('pick-files'),
  pickFolder: call('pick-folder'),
  folders: call('folders'),
  removeFolder: call('remove-folder'),
  scan: call('scan'),
  readTags: call('read-tags'),
  show: call('show'),
  takeOpened: call('take-opened'),
  onOpened: (fn) => ipcRenderer.on('opened', () => fn()),
  addFiles: (files) => ipcRenderer.invoke('add-paths', files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
});
