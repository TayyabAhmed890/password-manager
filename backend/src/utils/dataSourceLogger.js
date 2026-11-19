const logDataSource = (route, source) => {
  if (process.env.NODE_ENV === "production") return;
  console.info(`[data-source] route=${route} source=${source}`);
};

module.exports = logDataSource;
