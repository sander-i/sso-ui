// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

export interface BaseEntity {

    /**
     * 页码
     */
    pageIndex: number,

    /**
     * 每页大小
     */
    pageSize: number,

    /**
     * 开始时间
     */
    startTime: string;

    /**
     * 结束时间
     */
    endTime: string,

    /**
     * 创建用户
     */
    creator: string,

    /**
     * 创建时间
     */
    createdAt: string,

    /**
     * 更新用户
     */
    updator: string,

    /**
     * 更新时间
     */
    updatedAt: string,

}
