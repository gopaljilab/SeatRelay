import { chromium } from 'playwright'
import { assertLoopback,createFixtures } from '../tests/integration/local-fixtures.mjs'

const baseURL=assertLoopback(process.env.SEATRELAY_TEST_URL).origin
const fixtures=createFixtures()
const owner=fixtures.account('layout')
const team=fixtures.organization(owner,'layout')
const browser=await chromium.launch()
try{
 const {client}=await fixtures.verifiedAccount(owner)
 for(const result of [await client.from('profiles').insert({display_name:owner.name}),await client.from('organizations').insert(team)]){
   if(result.error) throw new Error('Layout setup failed')
 }
 const page=await browser.newPage({baseURL,reducedMotion:'reduce'})
 let errors=0
 page.on('pageerror',()=>errors++)
 page.on('console',message=>{if(message.type()==='error') errors++})
 const routes=['/','/events','/demo/events','/about','/how-it-works','/privacy','/terms','/sign-up','/sign-in?recover=1','/sign-in','/attendee','/attendee/events','/attendee/waitlist','/attendee/offers','/attendee/notifications','/attendee/tickets','/account','/organizer','/organizer/events','/organizer/events/new','/organizer/check-in','/organizer/analytics','/organizer/settings','/organizer/preview']
 const widths=[320,375,390,430,768,1024,1440,1920]
 let checked=0
 for(const route of routes){
   await page.goto(route,{waitUntil:'domcontentloaded'})
   await page.locator('h1').first().waitFor()
   await page.evaluate(()=>document.fonts.ready)
   if(route==='/how-it-works') await page.waitForURL(baseURL+'/#how-it-works')
   else if(new URL(page.url()).pathname!==route.split('?')[0]) throw new Error('Unexpected redirect on '+route)
   for(const width of widths){
     await page.setViewportSize({width,height:850})
     const overflow=await page.evaluate(async()=>{
       await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
       return document.documentElement.scrollWidth-innerWidth
     })
     if(overflow>0){console.error(route,width,overflow);errors++}
     checked++
   }
   if(route==='/sign-in'){
     await page.getByLabel('Email address').fill(owner.email)
     await page.getByLabel('Password',{exact:true}).fill(owner.password)
     await page.getByRole('button',{name:'Sign in',exact:true}).click()
     await page.waitForURL(baseURL+'/attendee')
   }
 }
 console.log({checked,errors})
 if(errors) process.exitCode=1
} finally {
 await browser.close()
 fixtures.cleanup()
}
