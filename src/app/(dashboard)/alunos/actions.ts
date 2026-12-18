"use server";

import { studentPath } from "@/lib/routes";
import { deactivateStudent } from "@/modules/classes/class.service";
import { createStudent, setStudentStatus, updateStudent } from "@/modules/students/student.service";

import type { FormState } from "../_lib/form-state";
import { runAction } from "../_lib/run-action";

export async function createStudentAction(_previous: FormState, formData: FormData) {
  return runAction("createStudent", formData, (context, values) => createStudent(context, values), {
    message: "Aluno cadastrado.",
    redirectTo: (student) => studentPath(student.id),
  });
}

export async function updateStudentAction(id: string, _previous: FormState, formData: FormData) {
  return runAction(
    "updateStudent",
    formData,
    (context, values) => updateStudent(context, id, values),
    {
      message: "Aluno atualizado.",
      redirectTo: () => studentPath(id),
    },
  );
}

export async function deactivateStudentAction(id: string) {
  return runAction("deactivateStudent", null, (context) => deactivateStudent(context, id), {
    message: ({ endedEnrollments, freedLessons }) =>
      endedEnrollments || freedLessons
        ? `Aluno desativado. ${endedEnrollments} matrícula(s) encerrada(s) e ${freedLessons} vaga(s) futura(s) liberada(s).`
        : "Aluno desativado.",
  });
}

export async function reactivateStudentAction(id: string) {
  return runAction(
    "reactivateStudent",
    null,
    (context) => setStudentStatus(context, id, "ACTIVE"),
    {
      message: "Aluno reativado.",
    },
  );
}
