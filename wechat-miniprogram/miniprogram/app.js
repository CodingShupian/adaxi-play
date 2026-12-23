// 阿达西一起玩 — 微信小程序入口
const { loadProfile } = require('./utils/storage');

let localConfig = {};
try {
  localConfig = require('./config.local');
} catch (err) {
  localConfig = {};
}

App({
  globalData: {
    // 微信云开发环境 ID（在本地 config.local.js 中配置，不随公开仓库提交）
    cloudEnvId: localConfig.cloudEnvId || '',
    cloudReady: false,
    // 单机模式当前对局会话（跨页面共享）
    localSession: null,
    // 玩家个人资料（联机昵称与头像）
    userProfile: null,
  },

  onLaunch() {
    this.globalData.userProfile = loadProfile();

    if (typeof wx !== 'undefined' && wx.cloud) {
      try {
        const initOpts = { traceUser: true };
        if (this.globalData.cloudEnvId) {
          initOpts.env = this.globalData.cloudEnvId;
        }
        wx.cloud.init(initOpts);
        this.globalData.cloudReady = true;
      } catch (err) {
        console.warn('[WhoRU] 微信云开发初始化失败，将仅启用单机同屏模式:', err);
        this.globalData.cloudReady = false;
      }
    }
  },
});
