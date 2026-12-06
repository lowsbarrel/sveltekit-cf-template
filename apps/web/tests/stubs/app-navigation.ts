const noop = () => Promise.resolve();

export { noop as invalidate, noop as refreshAll, noop as goto };
