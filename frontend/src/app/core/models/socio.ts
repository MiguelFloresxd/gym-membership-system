/**
* Un socio tal como lo devuelve la API.
* Coincide campo por campo con la función aRespuesta() de
* backend/models/socio.model.js: lo que la base guarda en snake_case
* llega aquí en camelCase.
*/
export interface Socio {
 id: number;
 dni: string;
 nombre: string;
 paterno: string;
 materno: string | null;
 nombreCompleto: string;
 telefono: string | null;
 observaciones: string | null;
 creadoEn: string;
 enPapelera: boolean;
}

/**
* Lo que se ENVÍA al crear o editar. Son los seis campos que el backend
* acepta (la constante CAMPOS_DEL_SOCIO del controlador); cualquier otro
* hace que la API responda 400.
* Todos admiten null porque un campo opcional que se vacía se guarda
* como NULL, no como texto vacío.
*/
export interface DatosSocio {
 dni: string | null;
 nombre: string | null;
 paterno: string | null;
 materno: string | null;
 telefono: string | null;
 observaciones: string | null;
}
