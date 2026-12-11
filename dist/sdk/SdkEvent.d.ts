export declare enum SdkEvent {
    /** 小游戏切回前台并更新入口参数后触发，payload 为原生 onShow 参数。 */
    CHECK_SCENE = "CHECK_SCENE",
    /** 获取原生用户资料成功或微信授权按钮回调用户资料时触发，payload 为 userInfo。 */
    AUTHORIZE_FINISH = "AUTHORIZE_FINISH",
    /** 预留事件：当前库不主动触发，供业务层自定义扩展使用。 */
    UPDATE_MY_AUTHORIZE = "UPDATE_MY_AUTHORIZE",
    /** 发起或触发原生好友分享时触发，payload 为分享参数或结果。 */
    SHARE_APP = "SHARE_APP",
    /** 微信菜单触发分享到朋友圈时触发。 */
    SHARE_TIMELINE = "SHARE_TIMELINE",
    /** 微信菜单触发收藏时触发。 */
    ADD_TO_FAVORITES = "ADD_TO_FAVORITES",
    /** 添加桌面快捷方式成功时触发，payload 为原生结果。 */
    ADD_DESKTOP = "ADD_DESKTOP",
    /** 预留事件：当前库不主动触发，供业务层自定义扩展使用。 */
    AD_CLICK = "AD_CLICK",
    /** 预留事件：当前库不主动触发，供业务层自定义扩展使用。 */
    AD_BTN_SHOW = "AD_BTN_SHOW",
    /** 预留事件：当前库不主动触发，供业务层自定义扩展使用。 */
    AD_FINISH = "AD_FINISH"
}
