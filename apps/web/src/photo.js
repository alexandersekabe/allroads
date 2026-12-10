import { authed, updateUser } from './session.js'

// Shrinks a chosen image to a 256px square JPEG data URL so it is small enough to store on the user.
export function resizePhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const size = 256
      const side = Math.min(img.width, img.height)
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not a usable image.')) }
    img.src = url
  })
}

export async function savePhoto(file) {
  const photo = await resizePhoto(file)
  const { photo_url } = await authed('PUT', '/profile/photo', { photo })
  await updateUser({ photo_url })
}
