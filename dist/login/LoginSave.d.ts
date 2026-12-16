export interface LoginRecord {
    readonly key: string;
    readonly customKey: string;
    readonly value: number;
    readonly deadline: number;
}
export interface LoginSave {
    readonly isNew: boolean | null;
    readonly stage: number | null;
    readonly recordList: readonly LoginRecord[] | null;
}
export declare function readLoginSave(text: string): LoginSave;
