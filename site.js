// BoulderFling ana sayfası: rota tahtası künyesi (günün rotası derecesi + tarih) ve mod sekmeleri.
// Elle düzenlenir (build_site.py üretmez). Harici kaynak yok, veri toplanmaz.
(() => {
  const $ = (s, r = document) => r.querySelector(s)
  const all = (s, r = document) => [...r.querySelectorAll(s)]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const locale = document.currentScript?.dataset.locale || document.documentElement.lang

  // ---- Künye: uygulamadaki DailyRoute.grade(day:) ile aynı formül.
  // day = yerel takvimde 1 Ocak 1970'ten beri gün (GameMode.day(for:)); derece [V2…V8][day % 7].
  const now = new Date()
  const day = Math.floor((now.getTime() / 1000 - now.getTimezoneOffset() * 60) / 86400)
  const grade = $('#mh-grade'), date = $('#mh-date')
  if (grade) grade.textContent = 'V' + [2, 3, 4, 5, 6, 7, 8][day % 7]
  if (date) date.textContent = now.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')

  // ---- Mod sekmeleri: tek telefon, görünürken 3.2 sn'de bir sıradaki mod
  const section = $('#modes')
  if (!section) return
  const tabs = all('.tabs button', section)
  const img = $('.phone img', section), phone = $('.phone', section), pp = $('.pp', section)
  let index = 0, timer = null, visible = false, paused = reduced
  tabs.forEach(t => { const i = new Image(); i.src = t.dataset.shot })

  const show = i => {
    index = (i + tabs.length) % tabs.length
    tabs.forEach((t, k) => t.setAttribute('aria-pressed', String(k === index)))
    section.dataset.mode = String(index)
    const tab = tabs[index]
    if (img.getAttribute('src') === tab.dataset.shot) return
    phone.classList.add('dark')
    setTimeout(() => {
      img.src = tab.dataset.shot
      img.alt = tab.textContent.replace(/^\d+/, '').trim()
      phone.classList.remove('dark')
    }, reduced ? 0 : 180)
  }
  const schedule = () => {
    clearInterval(timer)
    timer = visible && !paused ? setInterval(() => show(index + 1), 3200) : null
  }
  const setPaused = p => {
    paused = p
    pp.setAttribute('aria-pressed', String(p))
    pp.setAttribute('aria-label', p ? pp.dataset.play : pp.dataset.pause)
    schedule()
  }
  tabs.forEach((t, k) => t.addEventListener('click', () => { show(k); setPaused(true) }))
  pp.addEventListener('click', () => setPaused(!paused))
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; schedule() }, { threshold: 0.35 }).observe(section)
  show(0)
  setPaused(paused)
})()
