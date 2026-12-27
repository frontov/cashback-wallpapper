const DEFAULT_SETTINGS = { size: 100, position: 62, font: 100 };

const state = {
  entries: [],
  settings: { ...DEFAULT_SETTINGS },
  theme: 'fir',
  customImage: null,
  customUrl: null,
  entriesExpanded: false,
  renderVersion: 0,
  blobVersion: -1,
  cachedBlob: null,
  activeBlobJob: null,
  ocrBusy: false,
  loadingBackground: false,
  downloading: false,
};

export { state, DEFAULT_SETTINGS };
