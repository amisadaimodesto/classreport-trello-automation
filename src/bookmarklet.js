/**
 * Class Report -> Trello Daily Automation (Bookmarklet)
 *
 * Lê o relatório diário em PDF diretamente da sessão autenticada do portal acadêmico,
 * extrai horários, tipos de aula e alunos, higieniza tags/status dos nomes,
 * renderiza as páginas do PDF em PNG sem definir como capa e cria o cartão
 * organizado com checklists no Trello.
 */

(async () => {
  const CONFIG = {
    trelloKey: "SEU_TRELLO_API_KEY",
    trelloToken: "SEU_TRELLO_TOKEN",
    erpBaseUrl: "https://erp.sua-escola.com.br",
    teacherId: "SEU_TEACHER_ID",
    // Mapeamento dos dias da semana (0 = Segunda ... 5 = Sábado) para os IDs das listas no Trello
    lists: {
      0: "ID_LISTA_SEGUNDA",
      1: "ID_LISTA_TERCA",
      2: "ID_LISTA_QUARTA",
      3: "ID_LISTA_QUINTA",
      4: "ID_LISTA_SEXTA",
      5: "ID_LISTA_SABADO"
    }
  };

  try {
    // 1. Carrega pdf.js dinamicamente via CDN caso ainda não esteja no contexto da página
    if (!window.pdfjsLib) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }

    // 2. Obtém a data local no formato YYYY-MM-DD e baixa o PDF usando os cookies da sessão
    const now = new Date();
    const todayIso = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .split("T")[0];
    const reportUrl = `${CONFIG.erpBaseUrl}/admin/reports/classes/teacher?teacher_id=${CONFIG.teacherId}&date=${todayIso}`;

    const resp = await fetch(reportUrl, { credentials: "include" });
    if (!resp.ok) {
      throw new Error("Falha ao baixar PDF. Verifique se está logado no Dashboard do portal.");
    }

    const pdfBuffer = await resp.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: pdfBuffer }).promise;

    // 3. Extrai textos de todas as páginas e renderiza cada página como imagem PNG (2x)
    const textItems = [];
    const pageImages = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      textItems.push(...textContent.items.map((item) => item.str.trim()).filter(Boolean));

      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await page.render({
        canvasContext: canvas.getContext("2d"),
        viewport
      }).promise;

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      pageImages.push(blob);
    }

    // 4. Higieniza ruídos/tags nos nomes dos alunos
    const cleanStudentName = (rawName) =>
      rawName
        .replace(/\[[^\]]*\]|\([^)]*\)/g, "")
        .replace(
          /\b(INATIVAR|INATIVO|ATIVO|ANTIGO|TEENS|TRANCADO|CANCELADO|REPOSI[ÇC][ÃA]O|EXPERIMENTAL|VIP|BOOK\s*\d+)\b/gi,
          ""
        )
        .replace(/\s+-\s*$/, "")
        .replace(/\s{2,}/g, " ")
        .trim();

    // 5. Estrutura os registros de aula encontrados no texto extraído
    const classes = [];
    for (let i = 0; i < textItems.length; i++) {
      if (
        /^\d+$/.test(textItems[i]) &&
        /^\d{2}\/\d{2}\/\d{4}$/.test(textItems[i + 2]) &&
        /^\d{2}:\d{2}$/.test(textItems[i + 3])
      ) {
        classes.push({
          student: cleanStudentName(textItems[i + 1]),
          date: textItems[i + 2],
          time: textItems[i + 3],
          lesson: textItems[i + 4]
        });
      }
    }

    if (!classes.length) {
      throw new Error("Nenhuma aula encontrada no PDF de hoje.");
    }

    // 6. Identifica a coluna correspondente ao dia da semana no Trello
    const dateStr = classes[0].date;
    const [dd, mm, yyyy] = dateStr.split("/").map(Number);
    const dayOfWeek = (new Date(yyyy, mm - 1, dd).getDay() + 6) % 7;
    const listId = CONFIG.lists[dayOfWeek];

    if (!listId) {
      throw new Error("Sem lista configurada no Trello para este dia da semana.");
    }

    const postTrello = (endpoint) => fetch(endpoint, { method: "POST" }).then((r) => r.json());

    // 7. Cria o cartão diário no Trello
    const card = await postTrello(
      `https://api.trello.com/1/cards?key=${CONFIG.trelloKey}&token=${CONFIG.trelloToken}&idList=${listId}&name=${encodeURIComponent(dateStr)}`
    );

    // 8. Anexa as capturas PNG e insere na descrição removendo a capa automática
    let imageStatus = "OK";
    const markdownImages = [];

    for (let i = 0; i < pageImages.length; i++) {
      try {
        const fileName = `Relatorio_${dateStr.replace(/\//g, "-")}_p${i + 1}.png`;
        const formData = new FormData();
        formData.append("file", pageImages[i], fileName);

        const attachResp = await fetch(
          `https://api.trello.com/1/cards/${card.id}/attachments?key=${CONFIG.trelloKey}&token=${CONFIG.trelloToken}&name=${encodeURIComponent(fileName)}`,
          { method: "POST", body: formData }
        );

        if (!attachResp.ok) {
          imageStatus = `Erro ${attachResp.status}`;
          break;
        }

        const attachment = await attachResp.json();
        if (attachment.url) {
          markdownImages.push(`![${fileName}](${attachment.url})`);
        }
      } catch (err) {
        imageStatus = err.message;
        break;
      }
    }

    if (markdownImages.length) {
      await fetch(
        `https://api.trello.com/1/cards/${card.id}?key=${CONFIG.trelloKey}&token=${CONFIG.trelloToken}&idAttachmentCover=&desc=${encodeURIComponent(markdownImages.join("\n\n"))}`,
        { method: "PUT" }
      );
    }

    // 9. Agrupa alunos por horário/tipo de aula e cria as checklists
    const groupedBlocks = new Map();
    for (const item of classes) {
      const key = `${item.time}|${item.lesson}`;
      if (!groupedBlocks.has(key)) {
        groupedBlocks.set(key, []);
      }
      groupedBlocks.get(key).push(item.student);
    }

    for (const [key, students] of groupedBlocks) {
      const [time, lesson] = key.split("|");
      const formattedHour = `${time.split(":")[0]}h`;
      const upperLesson = lesson.toUpperCase();
      const emoji = upperLesson.includes("MOVIE")
        ? "🎥"
        : upperLesson.includes("SONG")
        ? "🎵"
        : "📚";
      const checklistTitle = `${formattedHour}: ${emoji} ${upperLesson}`;

      const checklist = await postTrello(
        `https://api.trello.com/1/cards/${card.id}/checklists?key=${CONFIG.trelloKey}&token=${CONFIG.trelloToken}&name=${encodeURIComponent(checklistTitle)}`
      );

      for (const student of students) {
        await postTrello(
          `https://api.trello.com/1/checklists/${checklist.id}/checkItems?key=${CONFIG.trelloKey}&token=${CONFIG.trelloToken}&name=${encodeURIComponent(`${student} ()`)}`
        );
      }
    }

    alert(
      `Sucesso! Cartão ${dateStr} criado (${groupedBlocks.size} checklists). Imagem: ${imageStatus}`
    );
  } catch (err) {
    alert(`Erro: ${err.message}`);
  }
})();
