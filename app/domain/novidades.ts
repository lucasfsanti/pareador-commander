/**
 * Avisos de novidades para os organizadores.
 *
 * Cada aviso entra aqui junto da mudança que ele anuncia, com os itens que o
 * Lucas escolheu. A janela abre sozinha para o organizador sempre que o site é
 * aberto e há avisos que ele ainda não marcou como lidos (os novos junto dos
 * antigos não lidos). Cada organizador marca os seus: o que um leu continua
 * aparecendo para os outros. Publicar sem aviso novo não abre nada. Os tipos e
 * as regras (o que está lido, a ordem) vêm de @countergamehouse/libs/evento/novidades.
 */

import type { Novidade } from '@countergamehouse/libs/evento/novidades'

/** Avisos publicados, do mais recente para o mais antigo. */
export const NOVIDADES: Novidade[] = [
  {
    id: '2026-12-22',
    itens: [
      { titulo: 'Inscrição pelo cadastro do site, em todos os formatos:', texto: 'em Inscrições > "Nova inscrição", busque o jogador pelo nome ou pelo e-mail (quem já está inscrito não aparece). Não achou? Crie o login dele ali mesmo e passe a senha temporária.' },
      { titulo: 'O e-mail da inscrição agora é o do cadastro no site,', texto: 'e não mais o da conta Wizards. Se for convidar os jogadores pelo EventLink, confira se o e-mail é o mesmo da conta Wizards de cada um.' },
      { titulo: 'Estatísticas em qualquer ordem:', texto: 'em Eventos (Jogadores e Comandantes) e na página de cada comandante, clique no nome de uma coluna para ordenar por ela. As tabelas abrem pelo win rate, do maior para o menor.' },
      { titulo: 'Timer igual no organizador e no telão:', texto: 'o tempo segue o horário de término da rodada, então continua certo depois de recarregar a página e não atrasa com o telão em segundo plano.' },
    ],
  },
  {
    id: '2026-12-19',
    itens: [
      { titulo: 'Sem limite de tempo, no torneio todo ou só em algumas etapas:', texto: 'em Regras > "Sem limite de tempo", escolha o torneio todo, todo o top cut ou só as rodadas, as semifinais ou a final. Nessas etapas o timer começa em 00:00 e conta para cima, sem acabar, e o telão mostra "sem limite de tempo".' },
      { titulo: 'Dá para mudar no meio da rodada,', texto: 'nos dois sentidos: o timer guarda o tempo já jogado. Sem limite, continua contando dele; com tempo, mostra o que falta.' },
    ],
  },
  {
    id: '2026-12-18',
    itens: [
      { titulo: 'Novo formato Playoffs', texto: 'para 8 jogadores: duas mesas de 4, repescagem em duas mesas de 3 e as finais com a mesa Final e a mesa de Consolação. Na rodada 1, dá para trocar jogadores de mesa.' },
      { titulo: 'Jogadores escolhidos do cadastro:', texto: 'ao criar o Playoffs, busque cada jogador pelo nome ou pelo e-mail. Faltou alguém? Crie assim mesmo e complete em Inscrições.' },
      { titulo: 'Criar login para jogador novo:', texto: 'se a busca não achar o jogador, crie o login dele ali mesmo e passe a senha temporária. No primeiro acesso, o site pede para ele trocar a senha.' },
      { titulo: 'Listas secretas no Playoffs:', texto: 'cada jogador manda a própria lista pela página do evento, e ninguém vê as listas antes do fim, nem você.' },
    ],
  },
  {
    id: '2026-12-12',
    itens: [
      { titulo: 'Jogadores lançam o resultado da mesa', texto: 'pela página do evento. O resultado vale na hora; você só decide as mesas contestadas, e o que você lança é a palavra final.' },
      { titulo: 'Telão com a classificação final', texto: 'quando o torneio acaba.' },
      { titulo: 'Exportar para a Liga:', texto: 'copia o resultado para colar no site da Liga da loja.' },
      { titulo: 'Link do deck na inscrição', texto: 'e importação da lista pelo link do Moxfield ou do Archidekt.' },
      { titulo: 'Listas conferidas no Scryfall:', texto: 'nomes em português ou inglês, mais formatos de exportação aceitos e a linha com problema marcada no campo.' },
    ],
  },
]
