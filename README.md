# Class Report -> Trello Automation



Bookmarklet em JavaScript puro para extrair relatórios diários de aulas em PDF diretamente da sessão autenticada de um portal acadêmico e estruturar automaticamente cartões, capturas de tela e checklists organizadas no Trello.



## Funcionalidades



- **Extração via Sessão Autenticada:** Consome o endpoint do relatório diário em PDF aproveitando os cookies da sessão ativa do navegador (`credentials: "include"`), sem exigir backend intermediário.

- **Parsing e Renderização no Cliente:** Carrega `pdf.js` dinamicamente para extrair texto estruturado (data, horário, tipo de aula e aluno) e renderiza as páginas do PDF em imagens PNG de alta definição (`scale: 2`) via HTML5 `<canvas>`.

- **Higienização de Nomes:** Remove tags entre colchetes/parênteses e indicadores operacionais (`INATIVO`, `ATIVO`, `TRANCADO`, `CANCELADO`, `REPOSIÇÃO`, `EXPERIMENTAL`, `VIP`, `BOOK X`), adicionando `()` ao final de cada item para anotações rápidas.

- **Integração com Trello REST API:**

  - Identifica automaticamente a coluna correspondente ao dia da semana (`0 = Segunda` a `5 = Sábado`).

  - Anexa as imagens PNG do relatório e as incorpora via Markdown na descrição do cartão, removendo a definição automática de capa (`idAttachmentCover=`).

  - Agrupa os alunos por bloco de horário e tipo de aula em checklists separadas com prefixos visuais (`🎥`, `🎵`, `📚`).



## Estrutura do Repositório



```text

classreport-trello-automation/

├── src/

│   └── bookmarklet.js        # Código-fonte legível e comentado

├── dist/

│   └── bookmarklet.min.js    # Versão minificada em 1 linha pronta para favoritos

├── .gitignore

└── README.md

```



## Configuração e Instalação



1. **Obtenha suas credenciais do Trello:**

   - Acesse [Trello Power-Ups Admin](https://trello.com/power-ups/admin) para gerar sua **API Key** e autorizar um **Token** de acesso.

   - Copie os IDs das listas (colunas) do seu quadro no Trello correspondentes aos dias da semana (adicione `.json` ao final da URL do quadro no navegador para visualizar os IDs em `lists`).



2. **Configure o script:**

   - Abra `dist/bookmarklet.min.js` (ou edite `src/bookmarklet.js` e minifique) e substitua os placeholders:

     - `SEU_TRELLO_API_KEY`

     - `SEU_TRELLO_TOKEN`

     - `https://erp.sua-escola.com.br`

     - `SEU_TEACHER_ID`

     - `ID_LISTA_SEGUNDA` até `ID_LISTA_SABADO`



3. **Adicione aos Favoritos:**

   - Crie um novo favorito na barra do navegador e cole o conteúdo completo de `dist/bookmarklet.min.js` (iniciando em `javascript:`) no campo **URL**.



## Como Usar



1. Faça login no portal acadêmico e permaneça na página do **Dashboard** (não execute a partir da aba do Trello nem de um visualizador nativo de PDF, devido às políticas de CORS/CSP dos navegadores).

2. Clique no favorito salvo.

3. Aguarde o alerta de confirmação indicando a criação do cartão e das checklists.