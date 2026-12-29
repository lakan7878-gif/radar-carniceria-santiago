// Cortes que se pueden comparar. Los usan la web y el lector de precios.
// `patron` se busca en el nombre del producto, en minúsculas y sin tildes.

export const CORTES = [
  { id: 'malaya-cerdo', nombre: 'Malaya de cerdo', animal: 'cerdo', patron: /\bmalayas?\b/, habitual: true, exigeAnimal: true },
  { id: 'malaya-vacuno', nombre: 'Malaya de vacuno', animal: 'vacuno', patron: /\bmalayas?\b/, habitual: true, exigeAnimal: true },
  { id: 'costillar-cerdo', nombre: 'Costillar de cerdo', animal: 'cerdo', patron: /\bcostillar(es)?\b/, habitual: true },
  { id: 'lomo-vetado', nombre: 'Lomo vetado', animal: 'vacuno', patron: /\blomo vetado\b/, habitual: true },
  { id: 'lomo-liso', nombre: 'Lomo liso', animal: 'vacuno', patron: /\blomo liso\b/, habitual: true },
  { id: 'filete', nombre: 'Filete', animal: 'vacuno', patron: /\bfiletes?\b/, habitual: true },
  { id: 'sobrecostilla', nombre: 'Sobrecostilla', animal: 'vacuno', patron: /\bsobre ?costilla\b/, habitual: true },

  { id: 'abastero', nombre: 'Abastero', animal: 'vacuno', patron: /\babastero\b/ },
  { id: 'asado-carnicero', nombre: 'Asado carnicero', animal: 'vacuno', patron: /\basado (del? )?carnicero\b/ },
  { id: 'asado-tira', nombre: 'Asado de tira', animal: 'vacuno', patron: /\basado (de )?tira\b/ },
  { id: 'asiento', nombre: 'Asiento', animal: 'vacuno', patron: /\basiento\b/ },
  { id: 'choclillo', nombre: 'Choclillo', animal: 'vacuno', patron: /\bchoclillo\b/ },
  { id: 'entrana', nombre: 'Entraña', animal: 'vacuno', patron: /\bentranas?\b/ },
  { id: 'ganso', nombre: 'Ganso', animal: 'vacuno', patron: /\bganso\b/ },
  { id: 'huachalomo', nombre: 'Huachalomo', animal: 'vacuno', patron: /\bhuachalomo\b/ },
  { id: 'palanca', nombre: 'Palanca', animal: 'vacuno', patron: /\bpalanca\b/ },
  { id: 'plateada', nombre: 'Plateada', animal: 'vacuno', patron: /\bplateada\b/ },
  { id: 'pollo-ganso', nombre: 'Pollo ganso', animal: 'vacuno', patron: /\bpollo ganso\b/ },
  { id: 'posta-negra', nombre: 'Posta negra', animal: 'vacuno', patron: /\bposta negra\b/ },
  { id: 'posta-rosada', nombre: 'Posta rosada', animal: 'vacuno', patron: /\bposta rosada\b/ },
  { id: 'punta-ganso', nombre: 'Punta de ganso', animal: 'vacuno', patron: /\bpunta (de )?ganso\b/ },
  { id: 'punta-paleta', nombre: 'Punta paleta', animal: 'vacuno', patron: /\bpunta (de )?paleta\b/ },
  { id: 'punta-picana', nombre: 'Punta picana', animal: 'vacuno', patron: /\bpunta (de )?picana\b|\bpicanh?a\b/ },
  { id: 'tapabarriga', nombre: 'Tapabarriga', animal: 'vacuno', patron: /\btapabarriga\b/ },
  { id: 'tapapecho', nombre: 'Tapapecho', animal: 'vacuno', patron: /\btapapecho\b/ },

  { id: 'chuleta-centro', nombre: 'Chuleta centro', animal: 'cerdo', patron: /\bchuletas? (de )?centro\b/ },
  { id: 'chuleta-vetada', nombre: 'Chuleta vetada', animal: 'cerdo', patron: /\bchuletas? vetadas?\b/ },
  { id: 'lomo-centro', nombre: 'Lomo centro', animal: 'cerdo', patron: /\blomo (de )?centro\b/ },
  { id: 'lomo-vetado-cerdo', nombre: 'Lomo vetado de cerdo', animal: 'cerdo', patron: /\blomo vetado\b/, exigeAnimal: true },
  { id: 'pulpa-cerdo', nombre: 'Pulpa de cerdo', animal: 'cerdo', patron: /\bpulpa\b/, exigeAnimal: true },
];
