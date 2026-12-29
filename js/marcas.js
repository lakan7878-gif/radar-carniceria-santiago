// "Favorito" y "Ya fui", guardados en este navegador.

const CLAVE = 'radar-carnicero:marcas';

function leer() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE));
    return datos && typeof datos === 'object' ? datos : {};
  } catch {
    return {};
  }
}

export function crearMarcas() {
  const datos = leer();
  const conjuntos = {
    favorito: new Set(Array.isArray(datos.favorito) ? datos.favorito : []),
    visitado: new Set(Array.isArray(datos.visitado) ? datos.visitado : []),
  };

  return {
    tiene: (tipo, id) => conjuntos[tipo].has(id),

    /** Activa o desactiva la marca y devuelve cómo quedó. */
    alternar(tipo, id) {
      const conjunto = conjuntos[tipo];
      if (!conjunto.delete(id)) conjunto.add(id);
      try {
        localStorage.setItem(
          CLAVE,
          JSON.stringify({ favorito: [...conjuntos.favorito], visitado: [...conjuntos.visitado] }),
        );
      } catch {
        // Sin almacenamiento (modo privado): la marca dura hasta cerrar la página.
      }
      return conjunto.has(id);
    },
  };
}
