/**
 * 微信云开发跨同主体环境共享鉴权云函数（cloudbase_auth）
 * 允许同主体下的微信小游戏「阿达西一起玩」免重复购买云环境，直接安全调用联机房间云函数与数据库。
 */
const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

exports.main = async () => {
  const wxContext = cloud.getWXContext() || {};
  return {
    errCode: 0,
    errMsg: '',
    auth: JSON.stringify({
      fromAppid: wxContext.FROM_APPID || '',
      fromOpenid: wxContext.FROM_OPENID || wxContext.OPENID || '',
    }),
  };
};
