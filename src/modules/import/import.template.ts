import "server-only";

import { loadExcelJS } from "./exceljs";

const SHEETS: { name: string; headers: string[]; sample: string[] }[] = [
  {
    name: "Instruções",
    headers: ["Como usar"],
    sample: [
      "Preencha uma aba por tipo de dado. Pode deixar abas vazias. Não apague a primeira linha. Telefone com DDD. Datas em dia/mês/ano. Valores em reais, como 150,00. Pagamentos só entram se a coluna Confirmação estiver como sim. O local da turma precisa existir ou será criado com o nome informado.",
    ],
  },
  {
    name: "Alunos",
    headers: ["Código", "Nome", "Telefone", "E-mail", "Nascimento", "Observações", "Turma"],
    sample: ["A1", "Ana Souza", "21988887777", "ana@exemplo.com", "10/05/2012", "", "Sub-12"],
  },
  {
    name: "Modalidades",
    headers: ["Código", "Nome", "Descrição"],
    sample: ["M1", "Futevôlei", ""],
  },
  {
    name: "Serviços",
    headers: [
      "Código",
      "Nome",
      "Modalidade",
      "Formato",
      "Duração (min)",
      "Capacidade",
      "Preço",
      "Descrição",
    ],
    sample: ["S1", "Aula coletiva", "Futevôlei", "coletivo", "60", "8", "150,00", ""],
  },
  {
    name: "Turmas",
    headers: [
      "Código",
      "Nome",
      "Serviço",
      "Modalidade",
      "Local",
      "Professor",
      "Capacidade",
      "Duração (min)",
      "Início",
      "Dia",
      "Horário",
      "Descrição",
    ],
    sample: [
      "T1",
      "Sub-12",
      "Aula coletiva",
      "Futevôlei",
      "Arena",
      "",
      "8",
      "60",
      "01/03/2026",
      "segunda, quarta",
      "18:00",
      "",
    ],
  },
  {
    name: "Matrículas",
    headers: ["Código", "Aluno", "Telefone", "Turma"],
    sample: ["E1", "Ana Souza", "21988887777", "Sub-12"],
  },
  {
    name: "Cobranças",
    headers: [
      "Código",
      "Aluno",
      "Telefone",
      "Descrição",
      "Valor",
      "Vencimento",
      "Serviço",
      "Turma",
      "Observações",
    ],
    sample: [
      "C1",
      "Ana Souza",
      "21988887777",
      "Mensalidade março",
      "150,00",
      "10/03/2026",
      "Aula coletiva",
      "Sub-12",
      "",
    ],
  },
  {
    name: "Pagamentos",
    headers: [
      "Código",
      "Cobrança",
      "Aluno",
      "Telefone",
      "Valor",
      "Data",
      "Forma",
      "Confirmação",
      "Observações",
    ],
    sample: ["P1", "C1", "Ana Souza", "21988887777", "150,00", "05/03/2026", "Pix", "sim", ""],
  },
];

export async function buildOfficialTemplate() {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TeachFlow";
  for (const sheet of SHEETS) {
    const worksheet = workbook.addWorksheet(sheet.name);
    worksheet.addRow(sheet.headers);
    worksheet.addRow(sheet.sample);
    worksheet.getRow(1).font = { bold: true };
    sheet.headers.forEach((_, index) => {
      worksheet.getColumn(index + 1).width = 22;
    });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
