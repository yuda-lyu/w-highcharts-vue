/**
 * 執行fn期間收集其中對el開始觀察之ResizeObserver實例，內部使用
 *
 * Highcharts(11.4.8)每建一圖，onload時由Chart.setReflow無條件以全域ResizeObserver建立一個監聽容器之偵測器，且無任何解除機制(highstock.src.js:36551-36559、呼叫處:37262)，
 * 不論chart.reflow是否為false(本套件恆給false，該偵測器之回呼因此什麼都不做，純屬累積)；
 * 其回呼閉包持有該圖物件，故反覆重建時，已destroy之圖殼物件(Chart)隨次數累積無法回收(實測重建30次後存活Chart物件32個，捕捉並disconnect後為2個)；
 * 本函數於fn期間暫時包裝ResizeObserver.prototype.observe，記下觀察對象為el之實例，結束(含拋錯)即還原，呼叫端於圖表銷毀時對所收集之實例disconnect；
 * 只收集觀察el者：fn期間會同步執行使用端之回呼(例如chart.events.load)，使用端於其中另建而觀察其他元素之偵測器不屬本圖表，不得收集，否則重建時即被誤解除；
 * 不替換window.ResizeObserver本身，使用端回呼內若有函式庫存下該建構函數，存下者即為原生
 * 無ResizeObserver(例如伺服器端或舊瀏覽器)時直接執行fn，Highcharts改以window resize事件並於destroy時解除，無需處理
 *
 * @param {Function} fn 輸入同步執行之函數(例如建立Highcharts圖表)
 * @param {Array} list 輸入收集用陣列，觀察el之ResizeObserver實例會被push進去
 * @param {HTMLElement} el 輸入圖表容器元素
 * @returns {*} 回傳fn之回傳值
 */
function trackResizeObserver(fn, list, el) {

    //無window或無ResizeObserver
    if (typeof window === 'undefined' || typeof window.ResizeObserver !== 'function') {
        return fn()
    }

    //desc, prototype自有之observe, 無自有者(例如全域為繼承原生之子類別)為undefined
    let proto = window.ResizeObserver.prototype
    let desc = Object.getOwnPropertyDescriptor(proto, 'observe')
    let observe = proto.observe

    proto.observe = function(target, ...args) {
        if (target === el) {
            list.push(this)
        }
        return observe.call(this, target, ...args)
    }
    try {
        return fn()
    }
    finally {
        if (desc) {
            Object.defineProperty(proto, 'observe', desc)
        }
        else {
            delete proto.observe
        }
    }

}


export default trackResizeObserver
