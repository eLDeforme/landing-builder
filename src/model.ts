import { z } from 'zod'

export const uid = () => 'id' + crypto.getRandomValues(new Uint32Array(2)).join('')
export const sectionNames = {
  header: 'Encabezado',
  hero: 'Portada',
  cards: 'Servicios',
  about: 'Nosotros',
  gallery: 'Galería',
  benefits: 'Beneficios',
  reviews: 'Testimonios',
  stats: 'Estadísticas',
  faq: 'Preguntas frecuentes',
  cta: 'Llamada a la acción',
  map: 'Ubicación',
  form: 'Formulario',
  footer: 'Pie de página',
}
export const types = {
  text: 'Texto corto',
  email: 'Correo electrónico',
  tel: 'Teléfono',
  textarea: 'Texto largo',
  select: 'Lista desplegable',
  radio: 'Opción única',
  multiselect: 'Selección múltiple',
  checkbox: 'Casilla',
  date: 'Fecha',
  time: 'Hora',
  number: 'Número',
  hidden: 'Oculto',
}
export const templates = {
  impact: 'Impacto',
  conversion: 'Conversión',
  corporate: 'Corporativa',
  minimal: 'Minimalista',
  local: 'Local',
}
const id = z.string().regex(/^id[0-9]{1,24}$/)
const str = z.string().max(4000)
const image = z
  .string()
  .max(7_000_000)
  .regex(
    /^(?:|@(patagonia|bosque|lago|montana)|data:image\/(?:png|webp|jpeg|svg\+xml);base64,[a-zA-Z0-9+/]+=*)$/,
  )
// Las cuatro originales o una de la biblioteca (src/fuentes.ts).
const letra = z.string().regex(/^(serif|sans|classic|mono|f:[a-z0-9-]{1,80})$/)
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
// Tipografía: separación en centésimas de la letra e interlineado como múltiplo de su tamaño.
const separacion = z.number().min(-15).max(50)
const interlineado = z.number().min(0.7).max(3)
const grosor = z.enum(['auto', '300', '400', '500', '600', '700', '800'])
// Ajustes propios de una sección. Lo que no está definido usa el valor global.
const styleSchema = z.object({
  background: color.optional(),
  text: color.optional(),
  title: color.optional(),
  button: color.optional(),
  heading: letra.optional(),
  body: letra.optional(),
  titleScale: z.number().min(40).max(200).optional(),
  textScale: z.number().min(60).max(180).optional(),
  titleTracking: separacion.optional(),
  titleLeading: interlineado.optional(),
  textTracking: separacion.optional(),
  textLeading: interlineado.optional(),
  titleWeight: grosor.optional(),
})
const itemSchema = z.object({ id, title: str, text: str, image, alt: str })
const fieldSchema = z.object({
  id,
  type: z.enum(Object.keys(types) as (keyof typeof types)[]),
  label: str.max(140),
  placeholder: str,
  required: z.boolean(),
  half: z.boolean(),
  options: z.array(str).max(60),
  maxLength: z.number().int().min(1).max(4000),
  condition: z.object({ fieldId: id, value: str }).optional(),
})
const sectionSchema = z.object({
  id,
  kind: z.enum(Object.keys(sectionNames) as (keyof typeof sectionNames)[]),
  name: str,
  visible: z.boolean(),
  kicker: str,
  title: str,
  text: str,
  button: str,
  link: str,
  image,
  alt: str,
  items: z.array(itemSchema).max(24),
  align: z.enum(['left', 'center', 'right']),
  bg: z.enum(['base', 'tint', 'brand']),
  // Los valores por defecto permiten abrir proyectos guardados antes de existir estos campos.
  bgImage: image.default(''),
  bgMode: z.enum(['cover', 'tile']).default('cover'),
  bgOpacity: z.number().min(5).max(100).default(100),
  bgSize: z.number().min(20).max(800).default(160),
  inNav: z.boolean(),
  spacing: z.number().min(0).max(160),
  style: styleSchema.default({}),
})
export const projectSchema = z
  .object({
    version: z.literal(1),
    id,
    name: str.max(120),
    template: z.enum(Object.keys(templates) as (keyof typeof templates)[]),
    company: z.object({
      name: str,
      logo: image,
      symbol: z.boolean(),
      email: str,
      phone: str,
      address: str,
      hours: str,
      instagram: str,
      facebook: str,
      privacy: str,
      credit: str,
    }),
    design: z.object({
      primary: color,
      background: color,
      text: color,
      accent: color,
      heading: letra,
      // Los proyectos anteriores usaban siempre DM Sans en los textos.
      body: letra.default('sans'),
      radius: z.number().min(0).max(50),
      titleScale: z.number().min(65).max(140),
      overlay: z.number().min(5).max(85),
      shadow: z.boolean(),
      animated: z.boolean(),
      // Los valores por defecto reproducen el aspecto anterior a existir estos ajustes.
      textScale: z.number().min(60).max(180).default(100),
      titleTracking: separacion.default(-4.8),
      titleLeading: interlineado.default(1.07),
      textTracking: separacion.default(0),
      textLeading: interlineado.default(1.5),
      titleWeight: grosor.default('auto'),
      titleCase: z.enum(['none', 'uppercase']).default('none'),
      buttonShape: z.enum(['auto', 'square', 'round', 'pill']).default('auto'),
      buttonStyle: z.enum(['solid', 'outline']).default('solid'),
      buttonCase: z.enum(['none', 'uppercase']).default('none'),
      width: z.number().min(720).max(1800).default(1320),
      space: z.number().min(40).max(200).default(100),
    }),
    sections: z.array(sectionSchema).max(50),
    fields: z.array(fieldSchema).max(40),
    form: z.object({
      subject: str.max(150),
      thanks: str,
      action: z.enum(['thanks', 'redirect', 'download', 'whatsapp']),
      url: str,
      pdf: z
        .string()
        .max(16_000_000)
        .regex(/^(?:|data:application\/pdf;base64,JVBERi0[A-Za-z0-9+/]*=*)$/),
      pdfName: str,
    }),
    wa: z.object({
      enabled: z.boolean(),
      mode: z.enum(['direct', 'menu', 'team', 'lead']),
      number: str,
      message: str,
      greeting: str,
      side: z.enum(['right', 'left']),
      size: z.number().min(40).max(78),
      delay: z.number().min(0).max(60),
      device: z.enum(['all', 'mobile', 'desktop']),
      pulse: z.boolean(),
      label: str,
      options: z
        .array(
          z.object({
            id,
            label: str,
            number: str,
            message: str,
            image,
            role: str,
          }),
        )
        .max(15),
      schedule: z.boolean(),
      open: str,
      close: str,
      days: z.array(z.number().int().min(0).max(6)),
      zone: str,
      closed: str,
      afterHours: z.enum(['hide', 'notice', 'form']),
    }),
    seo: z.object({
      title: str,
      description: str,
      url: str,
      favicon: image,
      share: image,
      utm: z.boolean(),
      ga: str,
      gtm: str,
      pixel: str,
      ads: str,
    }),
  })
  .superRefine((p, ctx) => {
    for (const list of [p.sections, p.fields, p.wa.options, ...p.sections.map((s) => s.items)]) {
      if (new Set(list.map((x) => x.id)).size !== list.length)
        ctx.addIssue({ code: 'custom', message: 'Identificadores repetidos' })
    }
    for (const k of ['hero', 'header', 'footer', 'form']) {
      if (p.sections.filter((s) => s.kind === k).length > 1)
        ctx.addIssue({ code: 'custom', message: 'Sección única duplicada' })
    }
  })
export type Project = z.infer<typeof projectSchema>
export type SectionStyle = z.infer<typeof styleSchema>
export type Section = z.infer<typeof sectionSchema>
export type Field = z.infer<typeof fieldSchema>
export type Item = z.infer<typeof itemSchema>
export type Template = Project['template']
export type Patch = (update: Partial<Project>) => void
export const choiceTypes = ['select', 'multiselect', 'radio']
export const field = (type: Field['type'], label: string = types[type], required = false): Field => ({
  id: uid(),
  type,
  label,
  placeholder: '',
  required,
  half: false,
  options: ['Opción 1', 'Opción 2'],
  maxLength: type === 'textarea' ? 2000 : 180,
})
export const item = (title = 'Nuevo elemento', text = '', image = ''): Item => ({
  id: uid(),
  title,
  text,
  image,
  alt: '',
})
export function section(kind: Section['kind'], patch: Partial<Section> = {}): Section {
  return {
    id: uid(),
    kind,
    name: sectionNames[kind],
    visible: true,
    kicker: '',
    title: sectionNames[kind],
    text: '',
    button: kind === 'cta' ? 'Contactar' : '',
    link: 'form',
    image: '',
    alt: '',
    items: ['cards', 'benefits', 'gallery', 'reviews', 'stats', 'faq'].includes(kind) ? [item()] : [],
    align: 'left',
    bg: 'base',
    bgImage: '',
    bgMode: 'cover',
    bgOpacity: 100,
    bgSize: 160,
    inNav: false,
    spacing: 58,
    style: {},
    ...patch,
  }
}
export const contactOption = (label = 'Nueva consulta') => ({
  id: uid(),
  label,
  number: '',
  message: 'Hola, quisiera más información sobre {servicio}.',
  image: '',
  role: '',
})
export function project(name = 'Refugio Austral', template: Template = 'impact'): Project {
  const p: Project = {
    version: 1,
    id: uid(),
    name,
    template,
    company: {
      name,
      logo: '',
      symbol: true,
      email: '',
      phone: '',
      address: 'Puerto Natales, Chile',
      hours: '',
      instagram: '',
      facebook: '',
      privacy: 'Usaremos tus datos solo para responder a esta consulta por correo electrónico.',
      credit: '',
    },
    design: {
      primary: '#25483e',
      background: '#faf9f5',
      text: '#1c332e',
      accent: '#ffffff',
      heading: 'serif',
      body: 'sans',
      radius: 9,
      titleScale: 100,
      overlay: 31,
      shadow: false,
      animated: true,
      textScale: 100,
      titleTracking: -4.8,
      titleLeading: 1.07,
      textTracking: 0,
      textLeading: 1.5,
      titleWeight: 'auto',
      titleCase: 'none',
      buttonShape: 'auto',
      buttonStyle: 'solid',
      buttonCase: 'none',
      width: 1320,
      space: 100,
    },
    sections: [
      section('header', { title: '', button: 'Reservar', link: 'form' }),
      section('hero', {
        name: 'Portada',
        kicker: 'Patagonia chilena',
        title: 'Un refugio en la\nPatagonia',
        text: 'Cabañas privadas entre bosques, montañas y lagos del sur de Chile.',
        button: 'Explorar cabañas',
        link: 'cards',
        image: '@patagonia',
        alt: 'Cabaña frente a un lago de la Patagonia al atardecer',
      }),
      section('cards', {
        name: 'Cabañas',
        title: 'Nuestras cabañas',
        inNav: true,
        items: [
          item('Refugio Bosque', '2 personas · 1 dormitorio', '@bosque'),
          item('Refugio Lago', '4 personas · 2 dormitorios', '@lago'),
          item('Refugio Montaña', '6 personas · 3 dormitorios', '@montana'),
        ],
      }),
      section('about', {
        name: 'Experiencia',
        kicker: 'La experiencia',
        title: 'El sur, a tu ritmo',
        inNav: true,
        text: 'Despierta con vistas al lago, camina por senderos de bosque nativo y vuelve al calor de la leña. Te esperamos a pocos kilómetros de Puerto Natales.',
        image: '@lago',
        bg: 'tint',
      }),
      section('faq', {
        name: 'Preguntas frecuentes',
        title: 'Preguntas frecuentes',
        inNav: true,
        items: [
          item('¿Cómo puedo reservar?', 'Indica tus fechas en el formulario para consultar disponibilidad.'),
          item('¿Qué incluyen las cabañas?', 'Cocina equipada, calefacción, ropa de cama y terraza privada.'),
          item('¿Puedo viajar con mi mascota?', 'Cuéntanos en tu mensaje para ayudarte a elegir una cabaña.'),
        ],
      }),
      section('form', {
        name: 'Contacto',
        kicker: 'Reservas',
        title: 'Planea tu escapada',
        text: 'Déjanos tus fechas y te enviaremos la disponibilidad por correo.',
        button: 'Consultar disponibilidad',
        bg: 'tint',
      }),
      section('footer', { title: '', bg: 'brand', spacing: 36 }),
    ],
    fields: [
      field('text', 'Nombre', true),
      field('email', 'Correo electrónico', true),
      field('textarea', 'Mensaje', true),
      field('checkbox', 'Acepto el uso de mis datos para responder a mi consulta.', true),
    ],
    form: {
      action: 'thanks',
      subject: 'Nueva consulta desde la web',
      thanks: 'Gracias por escribirnos. Te responderemos pronto.',
      pdf: '',
      pdfName: '',
      url: '',
    },
    wa: {
      enabled: false,
      mode: 'direct',
      number: '',
      message: 'Hola, vi la web de {empresa} y me gustaría consultar disponibilidad.',
      greeting: '¿En qué podemos ayudarte?',
      side: 'right',
      size: 54,
      delay: 0,
      device: 'all',
      pulse: false,
      label: '',
      options: [contactOption('Reservas'), contactOption('Cómo llegar')],
      schedule: false,
      open: '09:00',
      close: '18:00',
      days: [1, 2, 3, 4, 5],
      zone: 'America/Santiago',
      closed: 'En este momento estamos fuera de horario. Te responderemos cuando volvamos.',
      afterHours: 'notice',
    },
    seo: {
      title: '',
      description: '',
      url: '',
      favicon: '',
      share: '',
      utm: false,
      ga: '',
      gtm: '',
      pixel: '',
      ads: '',
    },
  }
  return withTemplate(p, template)
}
export function withTemplate(p: Project, template: Template): Project {
  const presets: Record<Template, [string, string, string, string, Project['design']['heading'], number]> = {
    impact: ['#25483e', '#faf9f5', '#1c332e', '#ffffff', 'serif', 9],
    minimal: ['#202020', '#ffffff', '#222222', '#ffffff', 'classic', 1],
    conversion: ['#6d4beb', '#ffffff', '#191533', '#f6eec8', 'sans', 14],
    corporate: ['#12366a', '#ffffff', '#122c52', '#c7edff', 'sans', 5],
    local: ['#8a351c', '#fff8ef', '#52241b', '#ffdfab', 'serif', 32],
  }
  const [primary, background, text, accent, heading, radius] = presets[template]
  return {
    ...p,
    template,
    design: { ...p.design, primary, background, text, accent, heading, body: 'sans', radius },
  }
}
export function slug(name: string) {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 64)
      .replace(/^-|-$/g, '') || 'landing'
  )
}
export function secureUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {
    /* Incomplete while editing */
  }
  return ''
}
export function contrast(a: string, b: string) {
  const lum = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((n, w, i) => {
      const s = parseInt(hex.slice(i * 2 + 1, i * 2 + 3), 16) / 255
      return n + w * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
    }, 0)
  const l = lum(a),
    r = lum(b)
  return (Math.max(l, r) + 0.05) / (Math.min(l, r) + 0.05)
}
export const foreground = (c: string) => (contrast('#ffffff', c) > 4.5 ? '#ffffff' : '#131913')

// A neutral starting point for clients. The demo project remains available separately.
export function businessProject(name: string, template: Template): Project {
  const p = project(name, template)
  const page = section('hero', { title: name, text: '', button: 'Solicitar información', link: 'form' })
  const form = section('form', {
    name: 'Contacto',
    title: 'Contacto',
    text: 'Escríbenos y te responderemos por correo.',
    button: 'Enviar consulta',
    bg: 'tint',
  })
  const services = section('cards', {
    title: 'Servicios',
    inNav: true,
    items: [item('Servicio 1'), item('Servicio 2'), item('Servicio 3')],
  })
  const sections = [
    section('header', { title: '', button: 'Contactar' }),
    page,
    ...(template === 'conversion' ? [form, services] : [services, form]),
    ...(template === 'local' ? [section('map', { title: 'Dónde estamos' })] : []),
    section('footer', { title: '', bg: 'brand', spacing: 36 }),
  ]
  return {
    ...p,
    sections,
    company: { ...p.company, symbol: false, address: '' },
    wa: {
      ...p.wa,
      message: 'Hola, visité la web de {empresa} y quisiera más información.',
      options: [contactOption('Ventas'), contactOption('Atención al cliente')],
    },
  }
}
