# AlfredoG 🤎

Chat web de **AlfredoG**, un vato mexicano de 24 años (personaje de IA, siempre adulto), hecho para que **Cielo** platique desde el cel.
Es la versión web de [Kira AI](https://github.com/Alfredo829-dot/kira-ai) con otra personalidad.

**Abrir:** https://alfredo829-dot.github.io/alfredog/

## Cómo funciona
- Una sola página (HTML + JS, sin servidor propio ni build). Llama directo a Groq / Gemini con **tus llaves gratis**.
- Las llaves, el chat, los recuerdos y las fotos se guardan **solo en tu navegador** (localStorage / IndexedDB). **Ninguna llave va en este repo.**
- Primera vez: confirmas 18+, pones tu nombre y pegas tu llave gratis de Groq (hay guía paso a paso en la pantalla).

## Funciones (de Kira → web)
Chat estilo WhatsApp con burbujas completas · humores (8 + Auto que lee tu vibra) · filtro "humano" (sin voz de asistente, jerga MX) · recuerdos manuales ("AlfredoG, recuerda que…") y aprendidos solos · gustos / no-gustos · perfil local (largo, groserías, emojis, tono) · cadena de proveedores con llaves rotando (Groq ×3 → OpenRouter → Cohere → AIHubMix → Gemini ×3 → Pollinations) y enfriamiento de 60 s · investigar ("investiga sobre…", Wikipedia + DuckDuckGo con fuente) · fotos por chat ("mándame una foto tuya", "hazme una imagen de…") · 🔊 voz (Gemini TTS con voz diseñada masculina, caché; respaldo: voz del navegador) · 🎤 dictado · 8 juegos · 🎲 Sorpréndeme · reacciones con emojis flotantes · mensaje primero al regresar / a los 4 min callada · buscar en el chat · 5 colores · exportar (.txt / .json con fotos) e importar · +18 solo texto (opcional, con confirmación) · reintentar respuesta · instalar como app (Agregar a pantalla de inicio).

## Reglas duras
Solo mayores de 18. Nada con menores ni juvenil. Solo texto: **cero imágenes sexuales**. Si le preguntas en serio si es real o IA, dice la verdad: es una IA.

## Qué no se portó
Modelo local sin internet (llama.cpp), versión demo de 30 min, APK / permisos de Android, guardar a la galería (se descarga el archivo), avatar en video (aquí es foto con brillo suave).
