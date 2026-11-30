/// <reference types="vite/client" />

/*
  GT-259: the vite/client types live here, in the standard Vite
  scaffold location, instead of the tsconfig "types" array. A "types"
  entry applies to every program built on the tsconfig, including the
  isolated compile Vercel runs for the api/ functions, where
  vite/client cannot be resolved and the build log fills with TS2688
  ("Cannot find type definition file for 'vite/client'"). The
  triple-slash reference resolves from this file's own directory, so
  the app program keeps its ImportMeta types and no other program is
  forced to resolve them.
*/
