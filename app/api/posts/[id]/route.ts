import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'
import prisma from '../../../../lib/db'

export async function DELETE(
	_req: Request,
	context: { params: Promise<{ id: string }> }
) {
	try {
		const { id } = await context.params

		const session = await auth()
		if (!session?.user?.id) return NextResponse.json({error:'Unauthorized'}, {status:401})
		const result = await prisma.post.deleteMany({ where: { id, userId: session.user.id } })
		if (!result.count) return NextResponse.json({error:'Post not found'}, {status:404})
		return NextResponse.json({ success: true }, { status: 200 })
	} catch (error) {
		console.error('Delete post error:', error)
		return NextResponse.json({ error: 'Failed to delete post' }, { status: 500 })
	}
}
