import { and, eq, or } from "drizzle-orm"

import database from "@/globals/database"

export class UserFriendDatabase {
	async getMany(userId: number) {
		return await database.query.userFriend.findMany({
			where: eq(database.schema.userFriend.userId, userId)
		})
	}

	async getRequestsSent(userId: number) {
		return await database.query.userFriendRequest.findMany({
			where: eq(database.schema.userFriendRequest.fromUserId, userId)
		})
	}

	async getRequestsReceived(userId: number) {
		return await database.query.userFriendRequest.findMany({
			where: eq(database.schema.userFriendRequest.toUserId, userId)
		})
	}

	async areFriends(userId: number, friendId: number) {
		const result = await database.query.userFriend.findFirst({
			where: or(
				and(eq(database.schema.userFriend.userId, userId), eq(database.schema.userFriend.friendId, friendId)),
				and(eq(database.schema.userFriend.userId, friendId), eq(database.schema.userFriend.friendId, userId))
			)
		})
		return !!result
	}
}