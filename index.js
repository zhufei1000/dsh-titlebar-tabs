/**
 * dsh-titlebar-tabs —— 宿主半
 *
 * 这一半刻意是空的：顶部会话标签条需要的一切都在客户端就有
 * （`sessions.list` 的会话行、`uiSession.pendingInteractions` 的待交互、
 * `uiWorkspace.openSession` 的跳转）。没有宿主路由、没有后台轮询、没有窗口操作，
 * 因此也不需要宿主服务或配置 Schema。
 *
 * 保留这一行（而不是做成纯客户端 bundle）有三个实际好处：
 *   1. 插件管理页里有一行可开可关，出问题时能一键停掉；
 *   2. 关掉它时客户端半随之卸载，标签条、设置区块、订阅一起消失；
 *   3. 以后若要加「宿主半前置窗口」这类能力，行已经在，不用改动 patch。
 *
 * @module dsh-titlebar-tabs
 */

/**
 * 激活本插件。宿主半没有副作用。
 * @returns {void}
 */
export function apply() {}
