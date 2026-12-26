'use strict'
const {V} = require('../../dz/ng/4/variants.js')
const {hypot:h, sin, cos, sqrt, abs, max, min} = Math
const rad = Math.PI / 180, q = sqrt(3)

// u вправо, w к наблюдателю. Отрицательный знак у всех граней означает внутренность.
// Плоскость z=0 ограничивает чертёж, но сама по себе не даёт линию пересечения.
function bodies(v) {
  const {Dk,Hk,Xk,Yk,dk,Xc,Yc,Zc,alpha,beta,phi,Dp,Xp,Yp,Xt,Yt,Dt,Rt,Dc} = V[v]
  const cylinder = (x,r,b) => ([u,w,z]) => [h(u-x,z-Zc)-r,abs(w)-b]
  if(v<=5) return {
    T: ([u,w,z]) => [h(h(u,z)-60,w)-40],
    K: ([u,w,z]) => [h(u+Xk,w)-(Hk+z-110)*Dk/(2*Hk),z-110],
    C: p => [...cylinder(Xc,40,55)(p),Zc-p[2]]
  }
  if(v<=10) return {
    S: ([u,w,z]) => [h(u,w,z)-80,abs(w)-60],
    K: ([u,w,z]) => [h(u-Xk,w-Yk)-(Dk+(dk-Dk)*z/100)/2,z-100],
    C: ([u,w,z]) => [h(u+Xc,w-Yc)-30,z-100]
  }
  const a=alpha*rad, b=beta*rad, f=phi*rad
  if(v<=15) return {
    K: ([u,w,z]) => [(q*h(u,w)+z-125)/2],
    N: ([u,w,z]) => {
      const x=125/q-u, t=x*cos(f)+z*sin(f)
      return [h(w,z*cos(f)-x*sin(f))-t*Dk/300,t-150]
    },
    P: ([u,w,z]) => [z*cos(b)-u*sin(b),z*cos(a)+(u-55)*sin(a),abs(w)-80]
  }
  if(v<=20) return {
    S: p => [h(...p)-75],
    P: ([u,w,z]) => [Yp-w-Dp/4,(w-Yp+q*(u+Xp))/2-Dp/4,(w-Yp-q*(u+Xp))/2-Dp/4,z-95],
    L: ([u,w,z]) => [h(h(u-Xt,z-45)+20,w-Yt)-60]
  }
  if(v<=25) return {
    B: ([u,w,z]) => [h(h(w,z-50)+Rt-Dt/2,u+Xt)-Rt,abs(u+Xt)-40],
    K: ([u,w,z]) => [h(u-z/q,w)+z/4-60,z-120],
    C: cylinder(Xc,Dc/2,65)
  }
  return {
    R: ([u,w,z]) => [80-h(100-h(u,w),min(0,z-sqrt(5775))),z-120],
    N: ([u,w,z]) => [h(w,(z-25)*cos(a)-u*sin(a))-25,abs(u*cos(a)+(z-25)*sin(a)-50)-50],
    C: cylinder(-Xc,30,70)
  }
}

// Отбрасываем кубы, не пересекающие границу. Все невязки меняются не быстрее
// 1.31 мм на мм, расстояние до угла равно sqrt(3) половины ребра.
function trace(model, pair, eps=0.125) {
  const [A,B,C] = [...pair,Object.keys(model).find(k=>!pair.includes(k))].map(k=>model[k])
  const points=[]
  function visit(p,d) {
    if(p[2]<-d || p[2]>125+d) return
    const r=2.3*d
    if(abs(max(...A(p)))>r || abs(max(...B(p)))>r || max(...C(p)) < -r) return
    if(d>eps) {
      const s=d/2
      for(const i of [-s,s]) for(const j of [-s,s]) for(const k of [-s,s])
        visit([p[0]+i,p[1]+j,p[2]+k],s)
      return
    }
    const t=refine(A,B,p)
    if(t && t[2]>=-1e-6 && max(...C(t))>=-1e-6) {
      points.push(t)
      if(t[2]<0.4) {
        const end=refine(A,B,[t[0],t[1],0],true)
        if(end && max(...C(end))>=-1e-6) points.push(end)
      }
    }
  }
  visit([0,0,0],128)
  return points
}

// Итерация по двум касательным плоскостям, с минимальной длиной поправки.
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
function gradient(F,p) {
  return p.map((_,i)=>{
    const t=p.slice()
    t[i]+=1e-5
    const a=max(...F(t))
    t[i]-=2e-5
    return (a-max(...F(t)))*5e4
  })
}
function refine(A,B,p,base=false) {
  for(let i=0;i<12;i++){
    const a=max(...A(p)), b=max(...B(p))
    if(max(abs(a),abs(b))<1e-8) return p
    const u=gradient(A,p),v=gradient(B,p)
    if(base) u[2]=v[2]=0
    const m=dot(u,u),n=dot(v,v),k=dot(u,v),det=m*n-k*k
    if(det<1e-12) return
    p=p.map((x,j)=>x-((a*n-b*k)*u[j]+(b*m-a*k)*v[j])/det)
  }
}
const names={
  полутор:'T', полуцилиндр:'C', цилиндр:'C', конус:'K', 'усечённый конус':'K',
  полусфера:'S', призма:'P', раструб:'R', 'наклонный цилиндр':'N'
}
function code(v,s) {
  if(s==='тор') return v<=20?'L':'B'
  if(s==='наклонный конус') return v<=15?'N':'K'
  return names[s]
}
const local=(xs,[x,y,z])=>[xs-x,y-100,z]
function residual(m,pair,p) {
  return max(...[...pair].map(k=>abs(max(...m[k](p)))))
}
// В таблице нет привязки листа. Принимаем поле 18 мм от крайней правой точки
// габарита чертежа-типа. На сравнение высот это соглашение не влияет.
function offset(v) {
  const {Xk,Dk,Xt,Xc,Dc,alpha}=V[v]
  if(v<=5) return 18+max(100,Xc+40)
  if(v<=10) return 18+max(80,Xk+Dk/2)
  if(v<=15) return 18+125/q
  if(v<=20) return 18+max(75,Xt+40)
  if(v<=25) return 18+max(120/q+30,Xc+Dc/2)
  return 18+max(75,100*cos(alpha*rad)+25)
}

// На верхней и нижней образующих цилиндра u и z заданы.
// Подстановка в уравнение второго тела даёт обе глубины, включая дальнюю.
function special(v,pair) {
  const {Xc,Zc,Dc,Xp,Yp,Dp}=V[v]
  const points=[]
  if(pair==='TC'||pair==='KC'||pair==='RC'){
    const u=pair==='RC'?-Xc:Xc
    const radius=pair==='TC'?40:pair==='KC'?Dc/2:30
    for(const z of [Zc+radius,Zc-radius]){
      let w2
      if(pair==='TC') w2=1600-(h(u,z)-60)**2
      if(pair==='KC') w2=(60-z/4)**2-(u-z/q)**2
      if(pair==='RC') w2=(100-sqrt(6400-(z-sqrt(5775))**2))**2-u*u
      if(w2>=0) for(const sign of [-1,1]) points.push([u,sign*sqrt(w2),z])
    }
  }
  if(pair==='SP') {
    for(const [u,w] of [[-Xp,Yp+Dp/2],[-Xp-q*Dp/4,Yp-Dp/4],[-Xp+q*Dp/4,Yp-Dp/4]]){
      if(h(u,w)<=75) points.push([u,w,sqrt(75**2-u*u-w*w)])
    }
  }
  // Радиус сферы-посредника минимален в ближайшей точке меридиана.
  // При фиксированном z квадрат глубины исключаем через радиус параллели.
  if(pair==='KN'||pair==='RN'){
    const {phi,alpha,Dk}=V[v]
    const f=(phi??alpha)*rad, g=sqrt(5775)
    const z=pair==='KN'?(125+3*125/q*Math.tan(f))/4:g-80*(g-25)/h(100,g-25)
    const r=pair==='KN'?(125-z)/q:100-sqrt(6400-(g-z)**2)
    // На наклонном теле расстояние до центра сферы равно
    // гипотенузе из радиуса сечения и смещения вдоль оси.
    const d=pair==='KN'?125/q/cos(f):0
    const k=pair==='KN'?Dk/300:0
    const c=d*d+(pair==='RN'?625:0)-r*r-(z-d*sin(f)- (pair==='RN'?25:0))**2
    for(const sign of [-1,1]){
      const t=(d+sign*sqrt(d*d-(1+k*k)*c))/(1+k*k)
      const u=pair==='KN'?125/q-(t-z*sin(f))/cos(f):(t-(z-25)*sin(f))/cos(f)
      if(t>=0 && abs(u)<r) for(const side of [-1,1]) points.push([u,side*sqrt(r*r-u*u),z])
    }
  }
  if(pair==='RN' && v===26) points.push([75,0,0])
  return points
}

const site=require('./site-answers.json').ng4
let count=0, linesChecked=0, worst=0
const errors=[]
for(const key of Object.keys(V)){
  const v=Number(key), m=bodies(v), xs=offset(v)
  const {answers,text}=site[v]
  const lines=answers.lines.map(({pair,chars})=>({pair:pair.split(' ∩ ').map(s=>code(v,s)).join(''),chars}))
  const numbers = [...text.join(' ').matchAll(/(\d+)(?:–(\d+))?/g)].flatMap(([,a,b])=>
    Array.from({length:b?Number(b)-Number(a)+1:1},(_,i)=>Number(a)+i))
  if(numbers.join()!==lines.flatMap(l=>l.chars.map(c=>c.n)).join()) errors.push([v,'text'])
  const [a,b,c]=Object.keys(m)
  for(const pair of [a+b,a+c,b+c]){
    const points=trace(m,pair)
    const line=lines.find(l=>l.pair===pair)
    if(!line){
      if(points.length) errors.push([v,pair,'нет линии'])
      continue
    }
    linesChecked++
    const listed=line.chars.map(t=>local(xs,t.p))
    for(const p of listed){
      count++
      const r=residual(m,pair,p)
      worst=max(worst,r)
      if(!Number.isFinite(r)||r>0.15) errors.push([v,pair,'поверхность',p,r])
    }
    const third=m[[a,b,c].find(k=>!pair.includes(k))]
    for(const p of special(v,pair)){
      if(residual(m,pair,p)>1e-6||max(...third(p))<0) continue
      points.push(p)
      // 1 мм — только поиск возможного соседа, не допуск на высоту.
      if(!listed.some(t=>h(...p.map((x,j)=>x-t[j]))<1))
        errors.push([v,pair,'нет точки рядом',[xs-p[0],p[1]+100,p[2]]])
    }
    for(const {why,p,n} of line.chars){
      if(why!=='fminsph') continue
      const candidates=special(v,pair).filter(t=>t[2]>0 && residual(m,pair,t)<1e-6)
      if(candidates.length && abs(candidates[0][2]-p[2])>0.05+1e-8)
        errors.push([v,pair,'z минимальной сферы',n,p[2],candidates[0][2]])
    }
    const heights=points.map(p=>p[2])
    for(const op of [min,max]){
      const z=op(...heights), shown=op(...listed.map(t=>t[2]))
      if(abs(z-shown)>0.05+1e-8) errors.push([v,pair,'высота',shown,z])
    }
  }
}
console.log(`ДЗ4: ${linesChecked} линий, ${count} точек, максимальная невязка ${worst.toFixed(4)} мм, расхождений ${errors.length} (варианты ${[...new Set(errors.map(e=>e[0]))].join(', ')})`)
process.exitCode=errors.length?1:0
