// Creación de elementos. El texto entra siempre como texto, nunca como HTML.

const SVG = 'http://www.w3.org/2000/svg';

function armar(nodo, atributos, hijos) {
  for (const [clave, valor] of Object.entries(atributos ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? '' : valor);
  }
  nodo.append(...hijos.flat().filter((hijo) => hijo !== null && hijo !== undefined && hijo !== false));
  return nodo;
}

export const el = (etiqueta, atributos, ...hijos) =>
  armar(document.createElement(etiqueta), atributos, hijos);

export const svg = (etiqueta, atributos, ...hijos) =>
  armar(document.createElementNS(SVG, etiqueta), atributos, hijos);
