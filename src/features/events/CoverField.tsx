import { useState } from 'react'

async function thumbnail(file: File) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 4*1024*1024) throw new Error()
  const image = await createImageBitmap(file)
  try {
    if (image.width*image.height > 24000000) throw new Error()
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    for (const width of [800,600,400,280]) {
      canvas.width = width
      canvas.height = width/2
      const scale = Math.max(width/image.width, canvas.height/image.height)
      context.fillStyle = '#fff'
      context.fillRect(0,0,width,canvas.height)
      context.drawImage(image,(width-image.width*scale)/2,(canvas.height-image.height*scale)/2,image.width*scale,image.height*scale)
      const encoded = canvas.toDataURL('image/jpeg',0.76).split(',')[1]
      if (encoded && encoded.length<=60000) return encoded
    }
    throw new Error()
  } finally { image.close() }
}

export function CoverField({value,change,busy,setBusy,disabled}:{
  value?:string; change:(value:string)=>void; busy:boolean; setBusy:(value:boolean)=>void; disabled:boolean
}) {
  const [failed,setFailed]=useState(false)
  return <div className="ev-field">
    <label htmlFor="cover-file">Cover image</label>
    <input type="file" id="cover-file" accept="image/jpeg,image/png,image/webp" disabled={busy||disabled}
      onChange={async e=>{
        const file=e.target.files?.[0]
        e.target.value=''
        if(!file) return
        setBusy(true)
        setFailed(false)
        try {change(await thumbnail(file))}
        catch {setFailed(true)}
        finally {setBusy(false)}
      }}/>
    <p className="ev-hint">JPEG, PNG or WebP up to 4 MB and 24 megapixels. Cropped to 2:1 and saved with your event.</p>
    {busy && <p role="status">Preparing image…</p>}
    {failed && <p role="alert">Choose a valid, smaller image. Your previous cover is unchanged.</p>}
    {value && <button className="ev-btn" type="button" disabled={busy||disabled} onClick={()=>{change('');setFailed(false)}}>Remove cover</button>}
  </div>
}
