// Copiar el enlace y confirmar antes de eliminar. Lo demás funciona sin JavaScript.
document.addEventListener('click', async (event) => {
  const id = event.target.dataset?.copiar
  if (!id) return
  const input = document.getElementById(id)
  input.select()
  try {
    await navigator.clipboard.writeText(input.value)
    event.target.textContent = 'Copiado'
  } catch {
    event.target.textContent = 'Usa Ctrl + C'
  }
})
document.addEventListener('submit', (event) => {
  const question = event.target.dataset.confirmar
  if (question && !window.confirm(question)) event.preventDefault()
})
