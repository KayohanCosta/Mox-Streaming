/** Dados reais dos vídeos de demonstração (iguais aos cadastrados no porteiro, tabela mox_titles). */
export type DemoTitle = { id: string; imdbId: string; label: string; name: string; year: number; duration: string; rating: string; ratingName: string; credit: string; license: string; summary: string; tech: string };

export const DEMO_TITLES: DemoTitle[] = [
  { id: 'teste-de-video', imdbId: 'tt2285752', label: 'teste de video', name: 'Tears of Steel', year: 2012, duration: '12 min 14 s', rating: '12', ratingName: '12 anos',
    credit: 'Blender Foundation', license: 'CC BY 3.0',
    summary: 'Curta de ficção científica: um grupo de guerreiros e cientistas tenta salvar o mundo de robôs gigantes, em Amsterdã.',
    tech: 'HLS · 5 qualidades (de 224×100 a 1680×750)' },
  { id: 'teste-mp4', imdbId: 'tt1254207', label: 'teste de video (MP4 simples)', name: 'Big Buck Bunny', year: 2008, duration: '9 min 56 s', rating: 'L', ratingName: 'Livre',
    credit: 'Blender Foundation', license: 'CC BY 3.0',
    summary: 'Um coelho gigante e gentil resolve dar o troco em três roedores que fazem a vida na floresta virar um pesadelo.',
    tech: 'MP4 único · 640×360' },
];

/** Título com licença que permite reprodução na MOX, identificado pelo IMDb. */
export const licensedTitle = (imdbId?: string | null) => imdbId ? DEMO_TITLES.find(title => title.imdbId === imdbId) : undefined;
