export enum CommandState {
    Created = "Created",
    Running = "Running",
    Succeeded = "Succeeded",
    Failed = "Failed",
    Canceled = "Canceled",
}

export enum CommandQueueMode {
    Sequential = "Sequential",
    Concurrent = "Concurrent",
}
