// Creator 在项目运行时提供 cc。这里仅声明库编译所用的接口。
declare module "cc" {
    export const sys: {
        readonly platform: string;
        readonly os: string;
    };

    export const game: {
        frameRate: number;
    };
}
